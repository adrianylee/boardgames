// Stands in for the hub Worker ("boardgames") in test/worker/party.e2e.ts. It refuses the first result report so the
// test sees the game Worker retry, keeps the rest, and shows what it got at GET /state.
const seen = { attempts: 0, accepted: [] };

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/state") return Response.json(seen);
    if (url.pathname === "/api/internal/result" && req.method === "POST") {
      const { token } = await req.json();
      if (++seen.attempts === 1) return Response.json({ error: "try later" }, { status: 503 });
      seen.accepted.push(token);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  },
};
