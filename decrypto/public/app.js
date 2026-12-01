const $ = (s) => document.querySelector(s),
  app = $("#app");
let state = null,
  ws = null,
  seat = null,
  homeTab = "create",
  sheetSide = null,
  chatTab = "table",
  laser = false,
  retry = 0,
  retryTimer,
  clueDebounce,
  toastTimer;
const drafts = new Map();
const unreadChat = new Set();
let laserMarks = [];
let activeStroke = null;
let renderPending = false;
let gameOrderOpen = true;
let clockAnchor = { server: Date.now(), local: 0 };
const seenNotices = new Set();
const inviteCode = new URLSearchParams(globalThis.location?.search ?? "")
  .get("room")
  ?.toUpperCase();
if (inviteCode && /^[A-Z]{4}$/.test(inviteCode)) {
  homeTab = "join";
  drafts.set("home-code", inviteCode);
}
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const me = () => state?.players.find((p) => p.id === state.me),
  teamName = (t) =>
    esc(state?.teamNames?.[t] ?? (t === 0 ? "White team" : "Black team"));
const btn = (label, action, cls = "", disabled = false) =>
  `<button class="${cls}" data-action="${esc(JSON.stringify(action))}" ${disabled ? "disabled" : ""}>${label}</button>`;
const person = (p) =>
  `<span class="dot" style="background:${p.color}"></span> ${esc(p.name)}`;
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").style.display = "none"), 4500);
}
function saved() {
  try {
    return JSON.parse(localStorage.getItem("decrypto-seats") || "[]");
  } catch {
    return [];
  }
}
function saveSeat(s) {
  localStorage.setItem(
    "decrypto-seats",
    JSON.stringify(
      [s, ...saved().filter((v) => v.code !== s.code)].slice(0, 12),
    ),
  );
}
function forget(code) {
  localStorage.setItem(
    "decrypto-seats",
    JSON.stringify(saved().filter((v) => v.code !== code)),
  );
  render();
}
async function api(path, body) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Connection failed");
  return j;
}
async function enter(mode, body) {
  try {
    const s = await api(
      mode === "create" ? "/api/create" : `/api/${body.code}/${mode}`,
      body,
    );
    seat = {
      ...s,
      name:
        body.name || saved().find((v) => v.code === s.code)?.name || "Player",
    };
    saveSeat(seat);
    sheetSide = null;
    openSocket();
  } catch (e) {
    toast(e.message);
  }
}
function openSocket() {
  clearTimeout(retryTimer);
  if (!seat) return;
  ws = new WebSocket(
    `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`,
  );
  const socket = ws;
  ws.onopen = () => {
    if (socket !== ws) return;
    retry = 0;
  };
  ws.onmessage = (e) => {
    if (socket !== ws) return;
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") {
      const previous = state;
      const oldRound = state?.round;
      state = m.state;
      clockAnchor = {
        server: state.serverNow ?? Date.now(),
        local: performance.now(),
      };
      if (previous?.code === state.code) {
        const newest = state.notices?.at(-1);
        if (newest && newest.id !== previous.notices?.at(-1)?.id)
          globalThis.decryptoCue?.("alert");
        else if (previous.phase !== state.phase || oldRound !== state.round)
          globalThis.decryptoCue?.("phase");
        else if ((previous.deadline || !state.deadline) &&
          state.activity?.at(-1)?.id !== previous.activity?.at(-1)?.id)
          globalThis.decryptoCue?.("move");
      }
      showNotices();
      if (sheetSide === null || previous?.phase === "lobby") sheetSide = me().team;
      if (oldRound !== state.round) {
        drafts.clear();
        unreadChat.delete("private");
      }
      if (state.privateChat === null) {
        unreadChat.delete("private");
        if (chatTab === "private") chatTab = "table";
      }
      markUnreadChat(previous);
      render();
      updateTimer();
      if (
        !activeStroke &&
        previous?.phase !== state.phase &&
        !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        app.animate?.(
          [
            { opacity: 0.65, transform: "translateY(4px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 180, easing: "ease-out" },
        );
      }
    } else if (m.type === "kicked") {
      const code = seat?.code;
      seat = null;
      state = null;
      clearTimeout(retryTimer);
      if (code) forget(code);
      toast("Your seat was removed by vote. You may join this room again.");
    } else if (m.type === "error") toast(m.message);
    else if (m.type === "laser") {
      showStroke({ ...m, expires: Date.now() + 5000 });
    }
  };
  ws.onclose = (e) => {
    if (socket !== ws) return;
    if (!seat) return;
    updateTimer();
    if (e.code === 4001 || e.code === 4003) {
      toast(
        e.code === 4003
          ? "You were removed from this lobby."
          : "This seat is open in another tab.",
      );
      seat = null;
      state = null;
      render();
      return;
    }
    if (++retry <= 6) {
      retryTimer = setTimeout(openSocket, Math.min(1000 * 2 ** retry, 15000));
    } else {
      toast("Connection lost. Rejoin from the home page.");
      state = null;
      seat = null;
      render();
    }
  };
}
function send(a) {
  if (ws?.readyState !== 1) {
    toast("Reconnect before making a move.");
    return;
  }
  ws.send(JSON.stringify(a));
}
setInterval(() => {
  if (ws?.readyState === 1) ws.send("ping");
}, 25000);
async function leave() {
  const old = seat;
  seat = null;
  state = null;
  laserMarks = [];
  drafts.clear();
  clearTimeout(retryTimer);
  if (ws) ws.close(1000);
  if (old) fetch(`/api/${old.code}/leave`, { method: "POST" }).catch(() => {});
  render();
}
function home() {
  return `<section class="home"><div class="intro"><div class="eyebrow">A private frequency / 03—12 players</div><h1>Your team gets it.<br>Theirs shouldn’t.</h1><p>Send three clues. Crack the code.<br>Keep your four words out of enemy hands.</p><div class="stand demo-stand"><div class="stand-head"><span>ENCRYPTED TRANSMISSION</span><span>01 / 04</span></div><div class="windows">${["Signal", "Orbit", "Velvet", "Echo"].map((w, i) => `<div class="word"><b>${i + 1}</b>${w}</div>`).join("")}</div></div><div class="row muted"><span>● PRIVATE TEAM CHANNELS</span><span>◷ MANUAL HOURGLASS</span></div><footer>Unofficial private adaptation. Original interface; no publisher artwork.<br>Based on Decrypto by Thomas Dagenais-Lespérance.</footer></div><div><section class="panel"><div class="tabs">${btn("Create a table", { local: "homeTab", value: "create" }, homeTab === "create" ? "active" : "")}${btn("Join a table", { local: "homeTab", value: "join" }, homeTab === "join" ? "active" : "")}</div><form id="entry"><label for="name">YOUR NAME</label><input id="name" name="name" maxlength="24" placeholder="Your callsign" required autocomplete="nickname" data-keep="home-name">${homeTab === "join" ? '<label for="room-code">ROOM CODE</label><input id="room-code" name="code" pattern="[A-Za-z]{4}" maxlength="4" placeholder="ABCD" required style="text-transform:uppercase;letter-spacing:6px" data-keep="home-code">' : ""}<label for="password">PASSWORD ${homeTab === "create" ? "(OPTIONAL)" : ""}</label><input id="password" name="password" type="password" maxlength="80" autocomplete="off" placeholder="${homeTab === "create" ? "Leave empty for code-only access" : "If the table uses one"}" data-keep="home-pass"><button class="primary full">${homeTab === "create" ? "Create table →" : "Join table →"}</button></form><p class="muted">Choose teams and variants inside the lobby. Up to 12 players.</p></section><section class="panel"><h3>Ongoing games</h3><p class="muted">Your saved seats on this browser. Empty tables close after 60 seconds.</p>${
    saved().length
      ? saved()
          .map(
            (s) =>
              `<div class="row spread rejoin"><span><b>${esc(s.code)}</b> · ${esc(s.name)}</span><div>${btn("Rejoin", { local: "resume", code: s.code }, "small")}${btn("×", { local: "forget", code: s.code }, "textbutton")}</div></div>`,
          )
          .join("")
      : '<div class="muted">No saved tables yet.</div>'
  }</section></div></section>`;
}
function lobby() {
  const p = me(),
    host = state.host === p.id;
  const counts = [0, 1].map(
    (t) => state.players.filter((p) => p.team === t).length,
  );
  const validTeams = state.three
    ? state.players.length === 3 && counts[0] === 2 && counts[1] === 1
    : counts.every((n) => n >= 2);
  return `<div class="panel"><h2>Set the table</h2><div class="settings"><label class="variant ${state.players.length !== 3 ? "unavailable" : ""}"><input id="three" type="checkbox" ${state.three ? "checked" : ""} ${host && state.players.length === 3 ? "" : "disabled"}> Three-player variant</label><label class="variant"><input id="laser-setting" type="checkbox" ${state.laser ? "checked" : ""} ${host ? "" : "disabled"}> Laser Drive 01 Expansion</label>${host ? btn("Shuffle teams", { type: "shuffle" }, "small") : ""}</div><p class="muted">Three-player mode unlocks at exactly 3 players. Otherwise each team needs at least 2. First highlighted seat gives the first clues.</p></div>
 <div class="teams">${[0, 1]
   .map((t) => {
     const ps = state.players
       .filter((p) => p.team === t)
       .sort((a, b) => a.order - b.order);
     return `<section class="panel team ${t ? "black" : "white"}"><div class="row spread"><h2>${teamName(t)}</h2><span>${ps.length} players</span></div>${p.team === t || host ? `<form class="team-name-form" data-team="${t}"><input name="name" value="${esc(state.teamNames?.[t] ?? (t ? "Black team" : "White team"))}" maxlength="28" required aria-label="Team name" data-keep="teamname-${t}-${esc(state.teamNames?.[t])}"><button class="small">Rename</button></form>` : ""}${ps.map((q, i) => `<div class="player ${i === 0 ? "first" : ""}">${person(q)}<span class="muted">${q.id === state.host ? "HOST" : ""} ${q.online ? "" : "offline"}</span><span class="spacer"></span><span class="tag">${q.ready ? "READY" : i === 0 ? "FIRST" : ""}</span>${host ? btn("↔", { type: "move", id: q.id, team: 1 - t }, "small") : ""}${host && i > 0 ? btn("↑", { type: "move", id: q.id, team: t, first: true }, "small") : ""}</div>`).join("")}<div style="margin-top:14px">${btn(p.team === t ? "Take first seat" : "Join this team", { type: "move", id: p.id, team: t, first: p.team === t }, "small")}</div></section>`;
   })
   .join("")}</div>
 <div class="row spread panel"><span>${state.players.filter((p) => p.ready).length}/${state.players.length} ready · ${state.players.length}/12 players</span><div class="row">${btn(p.ready ? "Not ready" : "I’m ready", { type: "ready" }, p.ready ? "" : "primary")}${host ? btn("Start game →", { type: "start" }, "primary", !validTeams || !state.players.every((p) => p.ready && p.online)) : ""}</div>${!validTeams ? '<p class="muted">Each team needs at least two players, or enable the 2 + 1 three-player variant.</p>' : ""}</div>${chat()}`;
}
function clueComment(key, location) {
  const note = state.notes?.[key]?.[0];
  const tooltipId = `${location}-${key}`;
  const dots = (note?.contributors ?? []).map(({ by, color }) => {
    const name = state.players.find((p) => p.id === by)?.name ?? "Former teammate";
    return `<span class="note-dot" style="background:${esc(color)}" title="${esc(name)}" aria-label="${esc(name)} contributed" role="img"></span>`;
  }).join("");
  return `<span class="comment-controls">${dots}<button type="button" class="add-note" data-note="${key}" aria-label="${note ? "Edit" : "Add"} clue comment" ${note ? `aria-describedby="${tooltipId}"` : ""}>+</button></span>${note ? `<span class="clue-comment" id="${tooltipId}" role="tooltip">${esc(note.text)}</span>` : ""}`;
}
function stand() {
  const p = me(),
    w = state.teams[p.team].words,
    voting = state.phase === "words";
  if (!w?.length)
    return `<div class="panel"><h2>Interceptor station</h2><p>You have no word stand. Listen and intercept.</p></div>`;
  const pointers = (i) =>
    state.players
      .filter((q) => q.team === p.team && state.votes[q.id] === i)
      .map(
        (q) =>
          `<span class="vote-pointer" style="color:${q.color}" title="${esc(q.name)}"><span>▼</span><small>${esc(q.name)}</small></span>`,
      )
      .join("");
  return `<div class="stand ${p.team ? "black" : ""}" data-surface="stand"><div class="stand-head"><span>${teamName(p.team)} / PRIVATE WORD STAND</span><span>TEAM EYES ONLY</span></div>${voting ? '<p class="vote-instruction">Click a word you want to replace, or pass. You can change your vote until everyone has voted.</p>' : ""}<div class="windows">${w.map((w, i) => `<div>${voting ? `<div class="vote-pointers">${pointers(i)}</div>` : ""}<${voting ? "button" : "div"} class="word ${voting ? "word-vote" : ""}" ${voting ? `data-action="${esc(JSON.stringify({ type: "wordVote", word: i }))}" aria-label="Vote to replace word ${i + 1}: ${esc(w)}"` : ""}><b>${i + 1}</b>${esc(w)}</${voting ? "button" : "div"}></div>`).join("")}</div>${voting ? `<div class="pass-row">${btn("Pass / skip", { type: "wordVote", word: -1 }, "primary")}<div class="vote-pointers">${pointers(-1)}</div></div>` : ""}</div>`;
}
function wordVote() {
  return `<p class="muted">${Object.keys(state.votes).length}/${state.players.filter((q) => q.team === me().team).length} teammates voted. A strict team majority replaces one word. Both teams’ selections lock together when the last eligible player votes.</p>`;
}

function cluePanel() {
  const p = me(),
    r = state.current[p.team],
    isGiver = r?.giver === p.id;
  const encryptors = state.current.map((round, team) => {
    const player = state.players.find((q) => q.id === round?.giver);
    return player ? `<span class="encryptor-chip ${team ? "black" : "white"}" title="${round.done ? "Clues locked" : "Writing clues"}">${person(player)}</span>` : "";
  }).join("");
  return `<section class="panel play-panel"><div class="clue-heading"><h2>Encrypt your clues</h2><div class="encryptor-list"><span>Encryptors:</span>${encryptors}</div></div>${state.laser ? `<p>Drive category: <b>${esc(state.category)}</b></p>` : ""}${isGiver ? `<form id="clues"><div class="transmission"><div class="vertical-code" aria-label="Secret code ${r.code.join(" ")}">${r.code.map((n) => `<span>${n}</span>`).join("")}</div><div class="clue-inputs">${r.clues.map((c, i) => `<input name="clue${i}" value="${esc(c)}" maxlength="50" aria-label="Clue for word ${r.code[i]}" placeholder="Your clue · up to 50 characters" data-keep="clue-${state.round}-${i}" ${r.done ? "disabled" : ""}>`).join("")}</div></div>${r.done ? "<p>Clues locked.</p>" : '<button class="primary">Finished giving clues</button>'}</form>` : "<p>Clues will appear when both encryptors finish.</p>"}</section>`;
}
function hourglass() {
  const used = state.timerUsed || !!state.deadline || state.pausedTimerMs != null;
  const canFlip = !used && !state.rosterPause && state.firstDone === state.me;
  const label = canFlip ? "Flip the 35-second hourglass" : used ? "Hourglass already flipped" : "Hourglass waiting for the first encryptor";
  const remaining = state.deadline ? Math.max(0, state.deadline - serverTime()) : (state.pausedTimerMs ?? (used ? 0 : 35000));
  return `<aside class="panel timer-card ${state.deadline ? "running" : ""} ${used ? "flipped" : ""}" style="--elapsed:-${Math.max(0, 35000 - remaining)}ms;--sand:${Math.min(1, remaining / 35000)}"><button type="button" class="hourglass-button" aria-label="${label}" title="${label}" data-action="{&quot;type&quot;:&quot;timer&quot;}" ${canFlip ? "" : "disabled"}><span class="hourglass-art" aria-hidden="true"><span class="hourglass-top"></span><span class="hourglass-bottom"></span><span class="hourglass-stream"></span></span></button><div id="timer" class="timer" aria-label="Seconds remaining">${Math.ceil(remaining / 1000)}s</div>${canFlip ? '<small>Click to flip</small>' : ""}</aside>`;
}
function guessPanel() {
  const p = me(),
    kind = state.phase,
    t = p.team,
    clueTeam = kind === "own" ? t : 1 - t,
    r = state.current[clueTeam];
  if (!r)
    return `<section class="panel play-panel"><h2>Listening station</h2><p>Waiting for the encryptor team.</p></section>`;
  const roster = state.players.filter(
    (q) => q.team === t && (kind === "intercept" || q.id !== r.giver),
  );
  const eligible = roster.some((q) => q.id === p.id);
  const solo = roster.length === 1;
  const value = state.guesses[kind][p.id] ?? [];
  const locked = state.locked[kind][t];
  const giver = state.players.find((q) => q.id === r.giver);
  const heading = kind === "own" ? `What did ${esc(giver?.name ?? "your encryptor")} mean?` : "Find their hidden sequence.";
  const clueRows = r.clues.map((c, i) =>
    `<div class="clue-line comment-cell"><b>${i + 1}</b><span class="clue-text">${esc(c) || "<em>(blank)</em>"}</span>${clueComment(`sheet-${clueTeam}-${state.round}-${i}`, "guess")}</div>`,
  ).join("");
  const selectors = [0, 1, 2].map((i) =>
    `<select name="digit${i}" aria-label="Guess for clue ${i + 1}" required data-keep="guess-${state.round}-${kind}-${i}" ${locked ? "disabled" : ""}><option value="">—</option>${[1, 2, 3, 4].map((n) => `<option ${value[i] === n ? "selected" : ""}>${n}</option>`).join("")}</select>`,
  ).join("");
  const controls = locked ? "<p>Team guess locked. Waiting for the table.</p>"
    : solo ? '<button class="primary">Submit guess</button>'
    : `<div class="row"><button>Share my guess</button>${btn("Confirm unanimous guess", { type: "lock", kind }, "primary")}</div>`;
  const ballots = solo ? "" : `<div class="guess-ballots">${roster.map((q) => `<div class="ballot row spread"><span>${person(q)}</span><b>${state.guesses[kind][q.id]?.join(" – ") ?? "Thinking…"}</b></div>`).join("")}</div>`;
  return `<section class="panel play-panel"><div class="eyebrow">${kind === "own" ? "Decode message" : "Intercept the opposition"}</div><h2>${heading}</h2><div class="clue-form">${clueRows}</div>${eligible ? `<form id="guess" data-solo="${solo}"><div class="guess-code">${selectors}</div>${controls}</form>${ballots}` : ""}</section>`;
}
function categoryPanel() {
  const p = me();
  const transmissions = state.current
    .map((r, t) => {
      if (!r) return "";
      const clues = r.clues
        .map((c, i) => {
          const claim =
            r.giver === p.id
              ? `<label><input type="checkbox" data-claim="${t},${i}" ${state.categoryClaims[t]?.[i] ? "checked" : ""}> Fits</label>`
              : `<span class="tag">${state.categoryClaims[t]?.[i] ? "FITS" : "NOT CLAIMED"}</span>`;
          return `<div class="ballot"><div class="row spread"><span>${i + 1}. ${esc(c) || "(blank)"}</span>${claim}${btn("Contest", { type: "contest", team: t, index: i }, "small", !state.categoryClaims[t] || state.contests.some((c) => c.team === t && c.index === i))}</div></div>`;
        })
        .join("");
      return `<h3>${teamName(t)} transmission</h3>${clues}${r.giver === p.id && !state.categoryClaims[t] ? btn("Declare: none fit", { type: "claim", team: t, index: 0, valid: false }, "small") : ""}`;
    })
    .join("");
  const contests = state.contests
    .map((c, i) => {
      let result = c.resolved
        ? `vote resolved — ${c.valid ? "fits" : "does not fit"}`
        : !c.second
          ? `awaiting second ${c.by !== p.id ? btn("Second contest", { type: "second", contest: i }, "small") : ""}`
          : `<div class="row">${btn("Fits category", { type: "vote", contest: i, valid: true }, "small")}${btn("Does not fit", { type: "vote", contest: i, valid: false }, "small")}<span>${Object.keys(c.votes).length}/${state.players.length} voted</span></div>`;
      return `<div class="status" style="margin-top:15px">${teamName(c.team)} clue ${c.index + 1}: ${result}</div>`;
    })
    .join("");
  return `<section class="panel"><div class="eyebrow">Laser Drive / human review</div><h2>${esc(state.category)}</h2><p>Encryptors mark every matching clue. Anyone may contest a claim; a different player must second it. A strict majority of the whole table decides; tied votes reject the category match.</p>${transmissions}${contests}<div style="margin-top:20px">${btn(state.categoryReady[p.id] ? "Review confirmed" : "Confirm category review", { type: "categoryReady" }, "primary", !!state.categoryReady[p.id])}<p class="muted">Unseconded contests expire when everyone confirms. All three fit: +1 red token (maximum 3). None fit: +1 black token.</p></div></section>`;
}
function discPanel() {
  const t = me().team;
  return `<section class="panel"><div class="eyebrow">Laser Drive / end-of-round attempt</div><h2>Spend two red tokens?</h2><p>Discuss at the table. One teammate commits your team’s choice. Both teams choose before either guess is revealed.</p>${state.discChoices[t] === null ? `<div class="row">${btn("Spend 2 laser tokens", { type: "discChoice", spend: true }, "primary", state.teams[t].laser < 2)}${btn("Pass", { type: "discChoice", spend: false })}</div>` : state.discChoices.some((x) => x === null) ? "<p>Waiting for the other team’s decision.</p>" : !state.discChoices[t] || state.discGuesses[t] ? "<p>Decision locked. Waiting for the table.</p>" : `<form id="disc"><label>OPPONENT WORD SLOT</label><select name="index">${[0, 1, 2, 3].map((i) => `<option value="${i}">${i + 1}</option>`).join("")}</select><label>EXACT WORD</label><input name="word" maxlength="50" required data-keep="disc-${state.round}"><button class="primary full">Commit keyword guess</button></form>`}</section>`;
}
function review() {
  return `<section class="panel"><div class="eyebrow">Transmission complete</div><h2>Round ${String(state.round).padStart(2, "0")} debrief</h2>${state.current.map((r, t) => (r ? `<div class="ballot"><b>${teamName(t)} code: ${r.code.join(" – ")}</b><p class="muted">Own guess ${r.own?.join("–") ?? "—"} · ${JSON.stringify(r.own) === JSON.stringify(r.code) ? "decoded" : "miscommunication"}${state.round > 1 ? ` · Interception ${r.intercept?.join("–") ?? "—"} ${JSON.stringify(r.intercept) === JSON.stringify(r.code) ? "successful" : "unsuccessful"}` : " · No interception in round one"}</p></div>` : "")).join("")}${state.discGuesses
    ?.filter(Boolean)
    .map(
      (g) =>
        `<p>Laser guess “${esc(g.word)}” for slot ${g.index + 1}: ${g.correct ? "correct" : "incorrect"}.</p>`,
    )
    .join(
      "",
    )}${btn(state.continue[me().id] ? "Ready for next round" : "Review complete →", { type: "continue" }, "primary", state.continue[me().id])}<p class="muted">${Object.keys(state.continue).length}/${state.players.length} ready. End conditions are checked after everyone reviews.</p></section>`;
}
function finalPanel() {
  const p = me(),
    t = p.team,
    f = state.final,
    other = 1 - t,
    canGuess = !state.three || t === 1;
  let body = "";
  if (!f.revealed) {
    body =
      canGuess && !f.guesses[t]
        ? `<form id="final"><div class="final-words">${[0, 1, 2, 3].map((i) => `<div><label>WORD ${i + 1}</label><input name="word${i}" maxlength="50" required data-keep="final-${state.round}-${i}"></div>`).join("")}</div><button class="full">Propose these four words</button></form>${Object.entries(
            f.drafts,
          )
            .map(
              ([id, w]) =>
                `<div class="ballot"><p>${esc(state.players.find((q) => q.id === id)?.name)}: ${w.map(esc).join(" / ")}</p>${btn("Agree & commit this set", { type: "finalAgree", player: id }, "small")}<span class="muted"> ${f.accepted[t]?.filter((v) => JSON.stringify(v.words) === JSON.stringify(w)).length ?? 0}/${state.players.filter((q) => q.team === t).length} agree</span></div>`,
            )
            .join("")}`
        : "<p>Your team is ready. Waiting for the other team’s sealed guesses.</p>";
  } else {
    body = [0, 1]
      .filter((i) => f.guesses[i])
      .map(
        (i) =>
          `<div class="revealed-guesses"><h3>${teamName(i)} guessed</h3><div class="final-words">${f.guesses[i].map((w, j) => `<div><b>${j + 1}</b> ${esc(w)} ${f.judgments[i] ? (f.judgments[i][j] ? "✓" : "✕") : ""}</div>`).join("")}</div></div>`,
      )
      .join("");
    const judging = 1 - f.turn,
      verifier = state.players.find((q) => q.id === f.verifiers[judging]);
    if (p.id === verifier?.id) {
      body += `<form id="judge"><h3>Verify ${teamName(f.turn)}’s words</h3><p class="muted">You are your team’s next clue giver. Accept exact or reasonably close guesses.</p><div class="final-words">${f.guesses[f.turn].map((w, i) => `<div><b>${i + 1}. ${esc(w)}</b><p class="muted">Your word: ${esc(state.teams[t].words[i])}</p><label><input type="checkbox" name="accept${i}" ${w.trim().toLowerCase() === state.teams[t].words[i]?.toLowerCase() ? "checked" : ""} data-keep="judge-${state.round}-${f.turn}-${i}"> Correct / close enough</label></div>`).join("")}</div><button class="primary full">Confirm decisions</button></form>`;
    } else
      body += `<p class="verification-wait">${esc(verifier?.name ?? "The next clue giver")} is verifying words for ${teamName(judging)}.</p>`;
  }
  return `<section class="panel"><div class="eyebrow">Final chance</div><h2>Four words. One last chance.</h2><p>Both teams guess simultaneously. Guesses stay sealed until both teams commit. ${state.provisional === "tie" ? "The team with more accepted words wins. Equal counts are a tie." : "The challenger is checked first, then the provisional winner if needed."}</p>${body}</section>`;
}
function ended() {
  return `<section class="panel"><div class="eyebrow">End of transmission</div><h1>${state.winner === "tie" ? "Draw." : teamName(state.winner) + " wins."}</h1><div class="grid2">${state.teams.map((t, i) => `<div><h3>${teamName(i)} words</h3><p>${t.words.map(esc).join(" · ") || "No stand"}</p></div>`).join("")}</div>${btn("Return everyone to lobby", { type: "rematch" }, "primary")}</section>`;
}

function sheet() {
  const history = state.teams[sheetSide].history;
  const current = state.current?.[sheetSide];
  const revealCurrent =
    current &&
    ["own", "intercept", "category"].includes(state.phase) &&
    !(state.phase === "own" && sheetSide !== me().team);
  const rows = [
    ...(revealCurrent ? [{ round: state.round, clues: current.clues }] : []),
    ...[...history].reverse(),
  ];
  const rounds = rows.map((r) => {
    const clues = r.clues.map((clue, i) => {
      const guess = (sheetSide === me().team ? r.own : r.intercept)?.[i];
      const digit = r.code?.[i];
      const result = guess == null && digit == null ? "" :
        `<span class="sheet-result" title="Guess / code" aria-label="${guess == null ? "" : "Guess " + guess + ", "}code ${digit}">${guess == null ? "" : guess + " / "}${digit}</span>`;
      return `<div class="sheet-line comment-cell"><span class="clue-text">${esc(clue) || '<em class="muted">(blank)</em>'}</span>${result}${clueComment(`sheet-${sheetSide}-${r.round}-${i}`, "field")}</div>`;
    }).join("");
    return `<div class="round-box"><h3>Round ${String(r.round).padStart(2, "0")}</h3>${clues}</div>`;
  }).join("");
  const bank = [1, 2, 3, 4].map((n) =>
    `<div><h3>${n}</h3>${history.flatMap((r) => r.code.map((v, i) => v === n ? `<p><span class="muted">${String(r.round).padStart(2, "0")}</span> ${esc(r.clues[i]) || "(blank)"}</p>` : "")).join("") || "<p>—</p>"}</div>`,
  ).join("");
  return `<section class="field-notes"><div class="row spread field-heading"><h2>Field notes</h2><div class="row">${btn(laser ? "Pen on" : "Pen", { local: "laser" }, laser ? "small laser-on" : "small")}${btn(`Flip to ${teamName(1 - sheetSide)}<span id="pen-other-sheet" class="unread-dot" aria-label="Recent pen mark" title="Recent pen mark on this sheet" hidden></span>`, { local: "flip" }, "small")}</div></div><div class="sheet ${sheetSide ? "black" : ""}" data-surface="sheet-${sheetSide}"><div class="sheet-head"><span>${teamName(sheetSide)} TRANSMISSIONS</span><span>PRIVATE TEAM COPY</span></div><div class="rounds">${rounds || '<div class="empty">No transmissions recorded yet.</div>'}</div><div class="sheet-head bank-heading">CONSOLIDATED CLUE BANK</div><div class="bank">${bank}</div></div></section>`;
}
function tokenIcon(kind, extra = "") {
  const path =
    kind === "white"
      ? '<path d="M8 19a9 9 0 0 1 16 0M11 21a5.5 5.5 0 0 1 10 0M16 22v5M12 27h8"/>'
      : kind === "black"
        ? '<path d="M9 9l14 14M23 9L9 23"/><path d="M6 16a10 10 0 1 0 20 0 10 10 0 1 0-20 0"/>'
        : '<circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="2"/>';
  return `<span class="token-icon ${kind} ${extra}" role="img" aria-label="${kind === "white" ? "Intercept" : kind === "black" ? "Miscommunication" : "Laser"} token" title="${kind === "white" ? "Intercept" : kind === "black" ? "Miscommunication" : "Laser"}"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">${path}</svg></span>`;
}
function scores() {
  return state.teams.map((t, i) => {
    const roster = state.players.filter((p) => p.team === i)
      .sort((a, b) => a.order - b.order)
      .map((p) => `<span class="score-player ${p.online ? "" : "offline"}" title="${esc(p.name)}${p.online ? "" : " (offline)"}">${person(p)}</span>`)
      .join("");
    const white = Array.from({ length: Math.max(2, t.white) }, (_, n) => tokenIcon("white", n < t.white ? "" : "unearned")).join("");
    const black = Array.from({ length: Math.max(2, t.black) }, (_, n) => tokenIcon("black", n < t.black ? "" : "unearned")).join("");
    const red = state.laser ? Array.from({ length: 3 }, (_, n) => tokenIcon("red", n < t.laser ? "" : "unearned")).join("") : "";
    return `<section class="score ${me().team === i ? "my-team" : ""}" aria-label="${teamName(i)}${me().team === i ? " (your team)" : ""}"><div class="score-heading"><h3>${teamName(i)}</h3>${roster}</div><div class="token-rack" aria-label="${t.white} intercept and ${t.black} miscommunication tokens">${white}${black}${red}</div></section>`;
  }).join("");
}
function tableVotes() {
  const v = state.tableVote,
    active = v && !v.resolved;
  return `<div class="table-votes"><div class="vote-tools"><select id="kick-target" aria-label="Select player to kick" data-keep="kick-target"><option value=""></option>${state.players
    .filter((p) => p.id !== state.me)
    .map(
      (p) =>
        `<option value="${p.id}">${esc(p.name)}${p.online ? "" : " (offline)"}</option>`,
    )
    .join(
      "",
    )}</select>${btn("Vote kick", { local: "kick" }, "small", active)}${btn("Propose a draw", { local: "draw" }, "small", active || ["lobby", "ended"].includes(state.phase))}</div>${active ? `<div class="table-ballot"><b>${v.kind === "kick" ? "Remove " + esc(state.players.find((p) => p.id === v.target)?.name ?? "player") + "?" : "End this game as a draw?"}</b> <span id="vote-timer"></span><div class="row">${btn("Yes", { type: "tableBallot", vote: v.id, yes: true }, v.votes[state.me] === true ? "small primary" : "small", !v.electorate.includes(state.me))}${btn("No", { type: "tableBallot", vote: v.id, yes: false }, v.votes[state.me] === false ? "small primary" : "small", !v.electorate.includes(state.me))}<small>${v.electorate.filter((id) => v.votes[id] === true).length}/${Math.floor(v.electorate.length / 2) + 1} yes needed</small></div><small>Unanswered votes become no at expiry.</small></div>` : ""}</div>`;
}
function chat() {
  const available = state.privateChat != null;
  const privateTab = chatTab === "private";
  const messages = privateTab ? state.privateChat : state.chat;
  const tab = (label, value, disabled = false) => {
    const selected = chatTab === value;
    const unread = unreadChat.has(value) && !disabled;
    return `<button type="button" class="${selected ? "active" : ""}" data-action="${esc(JSON.stringify({ local: "chatTab", value }))}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>${label}${unread ? '<span class="unread-dot" aria-label="New messages" title="New messages"></span>' : ""}</button>`;
  };
  const conversation = `<div class="chatlog" aria-live="polite">${messages?.length ? messages.map((m) => `<p><b style="color:${esc(m.color)}">${esc(m.name)}:</b> ${esc(m.text)}</p>`).join("") : '<p class="muted">No messages yet.</p>'}</div><form id="chat" class="chat-entry"><input name="text" maxlength="500" required placeholder="${privateTab ? "Message your team" : "Message everyone"}" aria-label="Chat message" data-keep="chat-${chatTab}" autocomplete="off"><button aria-label="Send message" title="Send (Enter)">➤</button></form>`;
  return `<section class="panel chat"><div class="tabs">${tab("Chat", "table")}${tab("Team", "private", !available)}${tab("Log", "log")}</div><div class="chat-body">${chatTab === "log" ? activityLog() : conversation}</div>${tableVotes()}</section>`;
}
function markUnreadChat(previous) {
  if (previous?.code !== state.code) return;
  for (const [tab, channel] of [["table", "chat"], ["private", "privateChat"]]) {
    const message = state[channel]?.at(-1);
    if (tab !== chatTab && message && message.player !== state.me &&
      message.id !== previous[channel]?.at(-1)?.id)
      unreadChat.add(tab);
  }
}
function cheatSheet() {
  const groups = [
    ["Game start", [
      [["words"], "Choose starting words"],
    ]],
    ["Each round", [
      [["clues"], "Encryptor writes clues · optional 35s timer"],
      [["own"], "Teammates decode clues"],
      [["intercept"], "Intercept opponents (round 2+)"],
      [["category", "disc", "review"], "Reveal, score, and review"],
    ]],
    ["End of game", [
      [["ended"], "At least one team has two white or two black tokens"],
      [["final"], "Final chance: guess, reveal, verify"],
    ]],
  ];
  return `<details class="panel turn-cheatsheet" ${gameOrderOpen ? "open" : ""}><summary>Game order</summary>${groups.map(([title, steps]) => `<h3>${title}</h3><ol>${steps.map(([phases, label]) => `<li ${phases.includes(state.phase) ? 'class="current" aria-current="step"' : ""}>${label}</li>`).join("")}</ol>`).join("")}</details>`;
}

function game() {
  const content = {
    words: wordVote,
    clues: cluePanel,
    own: guessPanel,
    intercept: guessPanel,
    category: categoryPanel,
    disc: discPanel,
    review,
    final: finalPanel,
    ended,
  };
  const main = state.rosterPause
    ? '<section class="panel"><h2>Waiting for players</h2><p>Play resumes automatically when the teams have enough players.</p></section>'
    : (content[state.phase]?.() ?? "");
  const stage = state.phase === "clues" ? `<div class="clue-stage">${main}${hourglass()}</div>` : main;
  return `<div class="status" role="status">${esc(state.rosterPause ? "Game paused: each team needs at least two players (2 + 1 in three-player mode). Invite someone to join; chat and draw voting still work." : state.event)}</div><div class="workspace"><div>${stand()}${stage}${state.round ? sheet() : ""}</div><aside class="sidebar"><div>${scores()}${cheatSheet()}</div>${chat()}</aside></div>`;
}
function preserve() {
  app
    .querySelectorAll("[data-keep]")
    .forEach((el) =>
      drafts.set(
        el.dataset.keep,
        el.type === "checkbox" ? el.checked : el.value,
      ),
    );
}
function activityLog() {
  return `<div class="activity-scroll" aria-label="Game log">${
    (state.activity ?? [])
      .slice(-20)
      .map(
        (m, i, arr) =>
          `<div class="activity-banner ${i === arr.length - 1 ? "latest" : ""}" style="--player-color:${esc(m.color)}"><span class="dot" style="background:${esc(m.color)}"></span><span><b>${esc(m.name)}</b> ${esc(m.text)}</span></div>`,
      )
      .join("") || '<small class="muted">Table moves will appear here.</small>'
  }</div>`;
}
function renderHeader() {
  const room = $("#room-heading"),
    round = $("#round-heading"),
    player = $("#seat-heading");
  room.hidden = player.hidden = $("#copy-invite").hidden = $("#leave-room").hidden = !state;
  round.hidden = !state?.round;
  room.textContent = state
    ? `Room ${state.code} / ${state.three ? "3-player" : "Standard"}${state.laser ? " / Laser Drive" : ""}`
    : "";
  round.textContent = state?.round ? `Round ${state.round}` : "";
  player.innerHTML = state ? person(me()) : "";
}
function render() {
  if (activeStroke && state?.code === activeStroke.room && !["lobby", "words"].includes(state.phase)) {
    renderPending = true;
    return;
  }
  activeStroke?.events.abort();
  activeStroke?.preview.remove();
  activeStroke = null;
  renderPending = false;
  if (!state) {
    chatTab = "table";
    unreadChat.clear();
  }
  if (!state || state.phase === "lobby") {
    laserMarks = [];
    laser = false;
  }
  gameOrderOpen = app.querySelector(".turn-cheatsheet")?.open ?? gameOrderOpen;
  preserve();
  const focus = document.activeElement?.dataset?.keep,
    selectionStart = document.activeElement?.selectionStart,
    selectionEnd = document.activeElement?.selectionEnd;
  renderHeader();
  app.classList.toggle("in-game", !!state);
  app.innerHTML = state ? (state.phase === "lobby" ? lobby() : game()) : home();
  app.querySelectorAll("[data-keep]").forEach((el) => {
    if (drafts.has(el.dataset.keep)) {
      if (el.type === "checkbox") el.checked = drafts.get(el.dataset.keep);
      else el.value = drafts.get(el.dataset.keep);
    }
    if (el.dataset.keep === focus) {
      el.focus();
      try {
        el.setSelectionRange(selectionStart, selectionEnd);
      } catch {}
    }
  });
  const log = $(".chatlog");
  if (log) log.scrollTop = log.scrollHeight;
  const activity = $(".activity-scroll");
  if (activity) activity.scrollTop = activity.scrollHeight;
  setupDrawing();
  laserMarks = laserMarks.filter((m) => m.expires > Date.now());
  for (const mark of laserMarks) drawLaser(mark);
  updatePenIndicator();
  updateTimer();
}
app.addEventListener("click", async (e) => {
  const note = e.target.closest("[data-note]");
  if (note) {
    openNotes(note.dataset.note);
    return;
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  e.preventDefault();
  const a = JSON.parse(b.dataset.action);
  if (!a.local) {
    send(a);
    return;
  }
  if (a.local === "kick") {
    const target = $("#kick-target").value;
    if (!target) {
      toast("Choose a player first.");
      return;
    }
    const name = state.players.find((p) => p.id === target)?.name;
    if (
      confirm(
        `Start a 30-second vote to remove ${name}? Their current seat is removed, but they can join again.`,
      )
    )
      send({ type: "proposeVote", kind: "kick", target });
    return;
  }
  if (a.local === "draw") {
    if (confirm("Propose ending this game as a draw?"))
      send({ type: "proposeVote", kind: "draw" });
    return;
  }
  if (a.local === "homeTab") homeTab = a.value;
  if (a.local === "chatTab") {
    chatTab = a.value;
    unreadChat.delete(chatTab);
  }
  if (a.local === "flip") sheetSide = 1 - sheetSide;
  if (a.local === "laser") laser = !laser;
  if (a.local === "forget") return forget(a.code);
  if (a.local === "resume") {
    const s = saved().find((v) => v.code === a.code);
    return enter("resume", s);
  }
  render();
});
app.addEventListener("change", (e) => {
  if (["three", "laser-setting"].includes(e.target.id))
    send({
      type: "settings",
      three: $("#three").checked,
      laser: $("#laser-setting").checked,
    });
  if (e.target.dataset.claim) {
    const [team, index] = e.target.dataset.claim.split(",").map(Number);
    send({ type: "claim", team, index, valid: e.target.checked });
  }
});
app.addEventListener("input", (e) => {
  if (e.target.closest("#clues")) {
    clearTimeout(clueDebounce);
    clueDebounce = setTimeout(() => {
      const f = $("#clues");
      if (f)
        send({
          type: "draft",
          clues: [0, 1, 2].map((i) => f.elements["clue" + i].value),
        });
    }, 500);
  }
});
app.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target,
    d = new FormData(f);
  if (f.matches(".team-name-form")) {
    send({
      type: "teamName",
      team: Number(f.dataset.team),
      name: d.get("name"),
    });
  }
  if (f.id === "entry") {
    enter(homeTab, {
      name: d.get("name"),
      password: d.get("password"),
      code: String(d.get("code") ?? "")
        .trim()
        .toUpperCase(),
    });
  }
  if (f.id === "clues") {
    clearTimeout(clueDebounce);
    send({ type: "clues", clues: [0, 1, 2].map((i) => d.get("clue" + i)) });
  }
  if (f.id === "guess")
    send({
      type: f.dataset.solo === "true" ? "lock" : "guess",
      kind: state.phase,
      code: [0, 1, 2].map((i) => Number(d.get("digit" + i))),
    });
  if (f.id === "chat") {
    send({ type: "chat", private: chatTab === "private", text: d.get("text") });
    f.elements.text.value = "";
    drafts.delete("chat-" + chatTab);
  }
  if (f.id === "disc")
    send({
      type: "discGuess",
      index: Number(d.get("index")),
      word: d.get("word"),
    });
  if (f.id === "final")
    send({
      type: "finalDraft",
      words: [0, 1, 2, 3].map((i) => d.get("word" + i)),
    });
  if (f.id === "judge")
    send({
      type: "judge",
      accept: [0, 1, 2, 3].map((i) => d.has("accept" + i)),
    });
});
function openNotes(key) {
  const dialog = $("#notes"),
    note = state.notes?.[key]?.[0];
  dialog.innerHTML = `<div class="row spread"><h2 id="note-title">Clue comment</h2><button type="button" id="close-notes" class="small">Close</button></div><form><label for="clue-comment-text">Visible to your team</label><textarea id="clue-comment-text" name="text" maxlength="${Math.max(300, note?.text.length ?? 0)}" required autofocus>${esc(note?.text)}</textarea><div class="row"><button class="primary">Save comment</button>${note ? '<button type="button" class="small" id="delete-note">Delete</button>' : ""}</div></form>`;
  dialog.onclick = (e) => {
    if (e.target.id === "close-notes") dialog.close();
    if (e.target.id === "delete-note") {
      send({ type: "note", key, text: "" });
      dialog.close();
    }
  };
  dialog.onsubmit = (e) => {
    e.preventDefault();
    send({
      type: "note",
      key,
      text: new FormData(e.target).get("text"),
    });
    dialog.close();
  };
  dialog.showModal();
}
function serverTime() {
  return clockAnchor.server + (performance.now() - clockAnchor.local);
}
function updateTimer() {
  const el = $("#timer");
  const remaining = state?.deadline ? Math.max(0, state.deadline - serverTime()) : 0;
  if (el && state?.deadline) {
    el.textContent = `${Math.min(35, Math.ceil(remaining / 1000))}s`;
    el.closest?.(".timer-card")?.style.setProperty("--sand", Math.min(1, remaining / 35000));
  }
  globalThis.decryptoTimer?.(ws?.readyState === 1 ? remaining : 0, state?.deadline);
  const v = $("#vote-timer");
  if (v && state?.tableVote && !state.tableVote.resolved)
    v.textContent = `${Math.max(0, Math.min(30, Math.ceil((state.tableVote.deadline - serverTime()) / 1000)))}s`;
}
setInterval(updateTimer, 200);
function setupDrawing() {
  if (!laser || state?.phase === "words") return;
  app.querySelectorAll("[data-surface]").forEach((el) => {
    el.classList.add("draw-target");
    const point = (event, rect) => [
      Math.round(10000 * Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))) / 10000,
      Math.round(10000 * Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))) / 10000,
    ];
    const addPoint = (stroke, event) => {
      stroke.points.push(point(event, stroke.rect));
      if (stroke.points.length > 120)
        stroke.points = stroke.points.filter((_, i) => i % 2 === 0);
    };
    const ownedBy = (e) => activeStroke?.target === el && activeStroke.pointer === e.pointerId;
    el.onpointerdown = (e) => {
      if (activeStroke || e.button !== 0 || e.target.closest("button")) return;
      const rect = el.getBoundingClientRect();
      try { el.setPointerCapture?.(e.pointerId); } catch {}
      const mark = {
        surface: el.dataset.surface,
        points: [point(e, rect), point(e, rect)],
        color: me().color,
        strokeId: crypto.randomUUID(),
      };
      const events = new AbortController();
      activeStroke = {
        ...mark,
        rect,
        room: state.code,
        target: el,
        pointer: e.pointerId,
        preview: drawLaser({ ...mark, preview: true }),
        events,
      };
      const options = { capture: true, signal: events.signal };
      window.addEventListener("pointermove", move, options);
      window.addEventListener("pointerup", (event) => finish(event, true), options);
      window.addEventListener("pointercancel", (event) => finish(event, false), options);
      window.addEventListener("blur", () => finish(e, false), options);
      e.preventDefault();
    };
    const move = (e) => {
      if (!ownedBy(e)) return;
      const samples = e.getCoalescedEvents?.();
      for (const sample of samples?.length ? samples : [e]) addPoint(activeStroke, sample);
      setStrokePoints(activeStroke.preview.firstElementChild, el, activeStroke.points);
    };
    const finish = (e, commit) => {
      if (!ownedBy(e)) return;
      const stroke = activeStroke;
      activeStroke = null;
      stroke.events.abort();
      stroke.preview.remove();
      if (commit) {
        addPoint(stroke, e);
        const { surface, points, color, strokeId } = stroke;
        showStroke({ surface, points, color, strokeId, expires: Date.now() + 5000 });
        send({ type: "laser", surface, points, strokeId });
      }
      if (renderPending) render();
    };
  });
}
function showStroke(mark) {
  laserMarks = laserMarks.filter((m) => m.expires > Date.now());
  if (mark.strokeId && laserMarks.some((m) => m.strokeId === mark.strokeId)) return;
  laserMarks.push(mark);
  drawLaser(mark);
  updatePenIndicator();
  setTimeout(updatePenIndicator, Math.max(0, mark.expires - Date.now()));
}
function updatePenIndicator() {
  const indicator = $("#pen-other-sheet");
  if (!indicator) return;
  const other = `sheet-${1 - sheetSide}`;
  const now = Date.now();
  indicator.hidden = !laserMarks.some((mark) => mark.surface === other && mark.expires > now);
}
function setStrokePoints(path, target, points) {
  path.setAttribute("points", points.map(
    ([x, y]) => `${x * target.clientWidth},${y * target.clientHeight}`,
  ).join(" "));
}
function drawLaser(m) {
  const target = app.querySelector(`[data-surface="${m.surface}"]`);
  if (!target) return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("laser-layer");
  svg.setAttribute(
    "viewBox",
    `0 0 ${target.clientWidth} ${target.clientHeight}`,
  );
  const path = document.createElementNS(svg.namespaceURI, "polyline");
  setStrokePoints(path, target, m.points);
  path.setAttribute("stroke", m.color);
  path.setAttribute("stroke-width", "4");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  const dot = document.createElementNS(svg.namespaceURI, "circle");
  dot.setAttribute("cx", m.points[0][0] * target.clientWidth);
  dot.setAttribute("cy", m.points[0][1] * target.clientHeight);
  dot.setAttribute("r", "2");
  dot.setAttribute("fill", m.color);
  svg.append(path, dot);
  target.append(svg);
  if (m.preview) return svg;
  const remaining = Math.max(0, (m.expires ?? Date.now() + 5000) - Date.now());
  svg.style.animation = `penFade 5s linear both`;
  svg.style.animationDelay = `-${Math.max(0, 5000 - remaining)}ms`;
  setTimeout(
    () => svg.remove(),
    Math.max(0, (m.expires ?? Date.now() + 5000) - Date.now()),
  );
}
$("#copy-invite").addEventListener("click", async () => {
  if (!state) return;
  const url = `${location.origin}/?room=${state.code}`;
  try {
    await navigator.clipboard.writeText(url);
    toast("Invite link copied");
  } catch {
    toast(url);
  }
});
$("#leave-room").addEventListener("click", leave);
$("#how-to-play").addEventListener("click", () => $("#full-rules").showModal());
$("#close-rules").addEventListener("click", () => $("#full-rules").close());
render();
// A lobby seat arrives through party-embed.js.
const partySeat = inviteCode && localStorage.getItem("decrypto-party-" + inviteCode);
if (partySeat) enter("resume", { code: inviteCode, token: partySeat });

function showNotices() {
  for (const n of state.notices ?? []) {
    if (seenNotices.has(n.id)) continue;
    seenNotices.add(n.id);
    if (state.serverNow - n.at > 5000) continue;
    const el = document.createElement("div");
    el.className = `event-banner ${n.team === 1 ? "black" : "white"}`;
    el.innerHTML = `${n.token ? tokenIcon(n.token) : ""}<strong>${esc(n.text)}</strong>`;
    $("#event-banners").append(el);
    setTimeout(() => el.remove(), 5000);
  }
}
