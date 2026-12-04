import { BUOYS, ROUNDS, SHAPES, SIZE, evaluate, hasMove, orient } from "./engine.js";

const $ = (id) => document.getElementById(id);
const coordinates = (index) => [index % SIZE, Math.floor(index / SIZE)];
const columns = "ABCDEFGHI";
const marks = ["◆", "●", "▲", "■"];
const query = new URL(location.href);
const roomCode = (value) => value.trim().toUpperCase();
const initialCode = roomCode(query.searchParams.get("room") ?? "");
const seatKey = (code) => `tideworks.seat.${code}`;
const ownTurn = () => state?.phase === "play" && state.turn === state.you;
let state, session, socket, reconnect, noticeTimer;
let retryDelay = 700;
let selected = null;
let anchor = null;
let hover = null;
let boardFocus = 0;
let rotation = 0;
let mirror = false;
let canPass = false;
let pending = false;
let chat = [];

function element(tag, content) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}

function notify(message, persistent = false) {
  clearTimeout(noticeTimer);
  $("notice").hidden = !message;
  $("notice").textContent = message;
  if (message && !persistent) noticeTimer = setTimeout(() => notify(""), 4000);
}

function show(section) {
  for (const name of ["home", "lobby", "table"]) $(name).hidden = name !== section;
  $("invite").hidden = section === "home";
}

function inviteURL(code) {
  const url = new URL("/", location.href);
  url.searchParams.set("room", code);
  return url;
}

function updateHome() {
  $("enter").textContent = $("code").value.trim() ? "Join table" : "Create table";
}

async function enter(event) {
  event.preventDefault();
  const name = $("name").value.trim();
  const code = roomCode($("code").value);
  $("enter").disabled = true;
  try {
    const response = await fetch(code ? `/api/${code}/join` : "/api/create", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    session = result;
    localStorage.setItem(seatKey(result.code), result.token);
    localStorage.setItem("tideworks.name", name);
    history.replaceState(null, "", inviteURL(result.code));
    connect();
  } catch (error) {
    notify(error.message || "Unable to join the table.");
  } finally {
    $("enter").disabled = false;
  }
}

function connect() {
  clearTimeout(reconnect);
  const url = new URL(`/api/${session.code}/socket`, location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("token", session.token);
  const connection = new WebSocket(url);
  socket = connection;
  connection.addEventListener("message", ({ data }) => {
    if (socket !== connection) return;
    const frame = JSON.parse(data);
    pending = false;
    if (frame.type === "error") {
      notify(frame.message);
      updateControls();
      return;
    }
    notify("");
    retryDelay = 700;
    const previous = state;
    state = frame.state;
    const gameChanged = previous?.revision !== state.revision || previous?.code !== state.code;
    if (gameChanged) {
      selected = anchor = hover = null;
      rotation = 0;
      mirror = false;
      canPass = ownTurn() && !hasMove(state, state.you);
    }
    chat = frame.chat;
    render(gameChanged);
  });
  connection.addEventListener("close", async (event) => {
    if (socket !== connection || !session) return;
    pending = false;
    updateControls();
    if (event.code === 4001) {
      notify("This seat is open in another tab. Reload here to take it back.", true);
      return;
    }
    notify("Reconnecting to the table…", true);
    try {
      const response = await fetch(`/api/${session.code}/resume?token=${encodeURIComponent(session.token)}`);
      if (socket !== connection) return;
      if (response.status === 403) {
        leave();
        notify("This seat expired. Join another table or start a new one.");
        return;
      }
    } catch {}
    if (socket !== connection) return;
    reconnect = setTimeout(connect, retryDelay);
    retryDelay = Math.min(8000, retryDelay * 2);
  });
}

function leave() {
  clearTimeout(reconnect);
  const old = socket;
  socket = null;
  old?.close();
  if (session) localStorage.removeItem(seatKey(session.code));
  session = state = null;
  pending = false;
  history.replaceState(null, "", "/");
  $("code").value = "";
  updateHome();
  show("home");
}

function send(type, details = {}) {
  if (socket?.readyState !== WebSocket.OPEN || !state) {
    notify("The connection is still opening.");
    return false;
  }
  if (pending && type !== "chat") return false;
  socket.send(JSON.stringify({ ...details, type, revision: state.revision }));
  if (type !== "chat") {
    pending = true;
    updateControls();
  }
  return true;
}

function seatList(target, score = false) {
  target.replaceChildren(...state.players.map((player, index) => {
    const li = element("li");
    const mark = element("span", marks[index]);
    mark.className = "seat-mark";
    mark.dataset.seat = index;
    mark.setAttribute("aria-hidden", "true");
    const identity = element("span", player.name);
    identity.append(element("small", player.bot ? "Bot" : index === state.you ? "You" : player.online ? "Online" : "Offline"));
    li.append(mark, identity);
    if (score) {
      li.append(element("strong", `${player.score} pts`));
      if (state.phase === "play" && index === state.turn) li.setAttribute("aria-current", "true");
    }
    return li;
  }));
}

function render(gameChanged) {
  if (state.phase === "lobby") {
    show("lobby");
    $("lobby-code").textContent = `Room ${state.code}`;
    $("lobby-note").textContent = state.hosted ? "Waiting for everyone to open the table."
      : state.isHost ? "Invite friends or add bots. Start with 2 to 4 seats." : "Waiting for the host to start.";
    seatList($("lobby-seats"));
    updateControls();
    return;
  }
  show("table");
  $("board").style.setProperty("--preview", `var(--player-${state.you})`);
  const round = `Round ${state.round} of ${ROUNDS}`;
  $("table-code").textContent = state.hosted ? round : `Room ${state.code} · ${round}`;
  const names = state.winners.map((seat) => state.players[seat].name);
  $("turn-status").textContent = state.phase === "done"
    ? `${names.join(" and ")} ${names.length === 1 ? "wins" : "tie for first"}`
    : ownTurn() ? "Your turn" : `${state.players[state.turn].name}’s turn`;
  seatList($("scores"), true);
  $("market-panel").hidden = state.phase === "done";
  if (gameChanged || !$("market").children.length) renderMarket();
  paintBoard();
  if (gameChanged) $("log").replaceChildren(...state.log.map((line) => element("li", line)));
  $("chat-count").textContent = chat.length ? `(${chat.length})` : "";
  const messages = chat.map(({ name, text }) => {
    const item = element("li");
    item.append(element("strong", name), document.createTextNode(`  ${text}`));
    return item;
  });
  if ($("messages").lastElementChild?.textContent !== messages.at(-1)?.textContent
      || $("messages").children.length !== messages.length) {
    $("messages").replaceChildren(...messages);
    $("messages").scrollTop = $("messages").scrollHeight;
  }
}

function shapeIcon(shape, turns, flipped) {
  const art = element("span");
  art.className = "shape";
  art.setAttribute("aria-hidden", "true");
  const offsets = orient(shape, turns, flipped);
  const width = 1 + Math.max(...offsets.map(([x]) => x));
  const height = 1 + Math.max(...offsets.map(([, y]) => y));
  art.style.gridTemplate = `repeat(${height}, 12px) / repeat(${width}, 12px)`;
  art.style.placeContent = "center";
  for (const [x, y] of offsets) {
    const block = element("b");
    block.style.gridArea = `${y + 1} / ${x + 1}`;
    art.append(block);
  }
  return art;
}

function renderMarket() {
  const oldFocus = [...$("market").children].indexOf(document.activeElement);
  $("market").replaceChildren(...state.market.map((id, index) => {
    const button = element("button");
    const chosen = selected === index;
    button.type = "button";
    button.setAttribute("aria-pressed", chosen);
    button.append(shapeIcon(SHAPES[id], chosen ? rotation : 0, chosen && mirror), element("span", SHAPES[id].name));
    button.addEventListener("click", () => {
      if (index !== selected) {
        selected = index;
        rotation = 0;
        mirror = false;
      }
      renderMarket();
      paintBoard();
    });
    return button;
  }));
  if (oldFocus >= 0 && ownTurn()) $("market").children[oldFocus]?.focus();
}

function actionAt(index) {
  const [x, y] = coordinates(index);
  return { slot: selected, x, y, rotation, mirror };
}

function previewAt(index) {
  if (!ownTurn() || selected === null || index === null) return null;
  const action = actionAt(index);
  try { return evaluate(state, state.you, action); }
  catch (error) { return { reason: error.message }; }
}

function paintBoard() {
  const preview = previewAt(hover ?? anchor);
  for (const [index, node] of [...$("board").children].entries()) {
    const [x, y] = coordinates(index);
    const owner = state.board[index];
    const buoy = BUOYS.includes(index);
    if (owner >= 0) {
      node.dataset.seat = owner;
      node.dataset.mark = marks[owner];
    } else {
      delete node.dataset.seat;
      delete node.dataset.mark;
    }
    node.className = "cell";
    node.classList.toggle("buoy", buoy);
    node.classList.toggle("preview", preview?.cells?.includes(index) ?? false);
    node.classList.toggle("invalid", Boolean(preview?.reason) && index === (hover ?? anchor));
    node.setAttribute("aria-label", `${columns[x]}${y + 1}, ${owner >= 0 ? state.players[owner].name + " dock" : "water"}${buoy ? ", buoy" : ""}`);
    node.tabIndex = index === boardFocus ? 0 : -1;
  }
  updateControls();
}

function updateControls() {
  if (!state) return;
  const ready = !pending && socket?.readyState === WebSocket.OPEN;
  const draft = ownTurn() && ready && !canPass;
  $("add-bot").hidden = $("remove-bot").hidden = $("start").hidden = state.hosted || !state.isHost;
  $("add-bot").disabled = !ready || state.players.length >= 4;
  $("remove-bot").disabled = !ready || !state.players.some((player) => player.bot);
  $("start").disabled = !ready || state.players.length < 2;
  $("reset").hidden = state.hosted || state.phase !== "done" || !state.isHost;
  $("reset").disabled = !ready;
  for (const button of $("market").children) button.disabled = !draft;
  $("rotate").disabled = $("flip").disabled = !draft || selected === null;
  const placement = previewAt(anchor);
  $("confirm").disabled = !draft || !placement?.cells;
  $("confirm").textContent = placement?.cells ? `Place dock (+${placement.points})` : "Place dock";
  $("pass").hidden = !ownTurn() || !canPass;
  $("pass").disabled = !ready;
  const preview = previewAt(hover ?? anchor);
  const text = !ownTurn() ? "" : canPass ? "No dock fits. Pass to end your turn."
    : preview?.reason ?? (preview ? `${preview.points} points at this position.`
      : selected === null ? "Choose a dock to preview." : "Select a square to mark the top-left of the dock.");
  if ($("placement").textContent !== text) $("placement").textContent = text;
}

function buildBoard() {
  $("columns").append(...[...columns].map((label) => element("span", label)));
  $("rows").append(...Array.from({ length: SIZE }, (_, row) => element("span", row + 1)));
  const decor = new Map([[0, 1], [1, 1], [9, 1], [10, 1], [11, 1], [20, 1], [24, 0], [25, 0],
    [26, 0], [34, 0], [43, 0], [44, 0], [29, 2], [30, 2], [39, 2], [40, 2], [48, 2], [66, 3],
    [67, 3], [68, 3], [77, 3], [78, 3], [79, 3]]);
  for (let index = 0; index < SIZE * SIZE; index++) {
    const tile = element("span");
    if (decor.has(index)) tile.dataset.seat = decor.get(index);
    else if (BUOYS.includes(index)) tile.className = "buoy";
    $("chart").append(tile);
    const node = element("button");
    node.type = "button";
    node.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") hover = index;
      if (state) paintBoard();
    });
    node.addEventListener("focus", () => {
      boardFocus = index;
      hover = index;
      paintBoard();
    });
    node.addEventListener("click", () => {
      if (!ownTurn() || selected === null) return;
      anchor = index;
      hover = null;
      paintBoard();
    });
    node.addEventListener("keydown", (event) => {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      const [x, y] = coordinates(index);
      const [dx, dy] = keys[event.key];
      const next = (value) => Math.max(0, Math.min(SIZE - 1, value));
      $("board").children[next(y + dy) * SIZE + next(x + dx)].focus();
    });
    $("board").append(node);
  }
  $("board").addEventListener("pointerleave", () => {
    hover = null;
    if (state && state.phase !== "lobby") paintBoard();
  });
  $("board").addEventListener("focusout", (event) => {
    if ($("board").contains(event.relatedTarget)) return;
    hover = null;
    if (state && state.phase !== "lobby") paintBoard();
  });
}

$("seat-form").addEventListener("submit", enter);
$("code").addEventListener("input", updateHome);
$("rules-button").addEventListener("click", () => $("rules").showModal());
$("invite").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(inviteURL(session.code).href);
    notify("Invite link copied.");
  } catch {
    notify(`Share room code ${session.code}.`, true);
  }
});
for (const [id, type] of Object.entries({ "start": "start", "add-bot": "addBot", "remove-bot": "removeBot", "pass": "pass", "reset": "reset" })) {
  $(id).addEventListener("click", () => send(type));
}
$("leave").addEventListener("click", leave);
$("rotate").addEventListener("click", () => {
  rotation = (rotation + 1) % 4;
  renderMarket();
  paintBoard();
});
$("flip").addEventListener("click", () => {
  mirror = !mirror;
  rotation = (4 - rotation) % 4;
  renderMarket();
  paintBoard();
});
$("confirm").addEventListener("click", () => {
  if (previewAt(anchor)?.cells) send("place", actionAt(anchor));
});
$("chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("message").value.trim();
  if (text && send("chat", { text })) $("message").value = "";
});

buildBoard();
$("name").value = localStorage.getItem("tideworks.name") ?? "";
if (/^[A-Z]{4}$/.test(initialCode)) {
  $("code").value = initialCode;
  const token = localStorage.getItem(seatKey(initialCode));
  if (token) {
    session = { code: initialCode, token };
    connect();
  }
}
updateHome();
