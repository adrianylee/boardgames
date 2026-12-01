// End-to-end check of friends against `node scripts/dev.mjs none`: two new local accounts share a lobby, one adds the
// other with the lobby's Add friend, sees them online and in a lobby, then invites them from a new lobby; the invite
// arrives on the friend's heartbeat with the inviter's display name and its code joins that lobby.
//   node scripts/e2e-friends.mjs
import assert from "node:assert/strict";

const HUB = process.env.HUB ?? "http://localhost:8787";
const tag = Math.random().toString(36).slice(2, 7);

function client() {
  let cookie = "";
  const call = async (path, body) => {
    const res = await fetch(HUB + path, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get("set-cookie");
    if (set?.startsWith("sid=")) cookie = set.split(";")[0];
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  };
  return { call };
}
function lobby(code, token) {
  const ws = new WebSocket(`${HUB.replace("http", "ws")}/api/party/${code}/socket?token=${token}`), frames = [];
  ws.onmessage = (e) => e.data !== "pong" && frames.push(JSON.parse(e.data));
  const until = async (test, label) => {
    for (const end = Date.now() + 8000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) {
      const f = frames.findLast((m) => m.type === "state");
      if (f && test(f.state)) return f.state;
    }
    throw Error(`timed out waiting for ${label}`);
  };
  return { ws, until, opened: new Promise((r) => (ws.onopen = r)) };
}

const A = client(), B = client(), C = client();
await A.call("/api/signup", { username: `fa_${tag}`, password: "pw" });
await B.call("/api/signup", { username: `fb_${tag}`, password: "pw" });
await C.call("/api/signup", { username: `fc_${tag}`, password: "pw" });
await B.call("/api/account", { name: `Bea ${tag}` });

const first = await A.call("/api/party", {});
await B.call(`/api/party/${first.code}/join`, {});
const guest = await client().call(`/api/party/${first.code}/join`, { name: "Guesty" });
const L = lobby(first.code, first.token);
await L.opened;
const state = await L.until((s) => s.members.length === 3, "three members");
assert.ok(state.members.every((m) => !("userId" in m)), "lobby frames carry no account ids");
const bea = state.members.find((m) => m.name === `Bea ${tag}`), guesty = state.members.find((m) => m.name === "Guesty");
assert.equal(bea.account, true);

await assert.rejects(A.call("/api/friends/add", { party: first.code, pid: guesty.pid }), /Guests/);
await assert.rejects(C.call("/api/friends/add", { party: first.code, pid: bea.pid }), /Join that lobby/);
console.log("ok: guests can't be added, and only members of the lobby can add from it");

const added = await A.call("/api/friends/add", { party: first.code, pid: bea.pid });
assert.equal(added.friend.name, `Bea ${tag}`, "the friend is named by display name");
const theirs = await B.call("/api/friends");
assert.deepEqual(theirs.friends.map((f) => f.name), [`fa_${tag}`], "adding is mutual");
console.log("ok: Add friend made both players friends at once");

await B.call("/api/presence", { party: first.code });
let mine = (await A.call("/api/friends")).friends;
assert.equal(mine[0].online, true);
assert.equal(mine[0].inLobby, true);
await B.call("/api/presence", { party: null });
mine = (await A.call("/api/friends")).friends;
assert.deepEqual([mine[0].online, mine[0].inLobby], [true, false]);
console.log("ok: the friends list shows Bea online, then in a lobby, then online with no lobby");

L.ws.close();
const second = await A.call("/api/party", {});
await assert.rejects(A.call("/api/friends/invite", { id: mine[0].id, party: "ZZZZ" }), /lobby/);
await assert.rejects(C.call("/api/friends/invite", { id: mine[0].id, party: second.code }), /only invite friends/);
await A.call("/api/friends/invite", { id: mine[0].id, party: second.code });
const { invites } = await B.call("/api/presence", { party: null });
assert.equal(invites.length, 1);
assert.equal(invites[0].name, `fa_${tag}`);
assert.equal(invites[0].party, second.code);
assert.ok(invites[0].expires - Date.now() > 9 * 60000 && invites[0].expires - Date.now() <= 10 * 60000, "invites last 10 minutes");
console.log(`ok: Bea's heartbeat brought the invite from fa_${tag} to lobby ${second.code}`);

const joined = await B.call(`/api/party/${invites[0].party}/join`, {});
const L2 = lobby(second.code, second.token);
await L2.opened;
await L2.until((s) => s.members.some((m) => m.pid === joined.pid && m.name === `Bea ${tag}`), "Bea in the invited lobby");
await B.call("/api/invites/dismiss", { id: invites[0].id });
assert.equal((await B.call("/api/presence", { party: second.code })).invites.length, 0, "a dismissed invite is gone");
console.log("ok: the invite's Join put Bea in the lobby, and dismissing clears it");

await A.call("/api/friends/remove", { id: mine[0].id });
assert.equal((await B.call("/api/friends")).friends.length, 0, "removing is mutual");
console.log("ok: Remove unfriends both ways");
L2.ws.close();
