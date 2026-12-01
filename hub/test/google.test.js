import { test } from "node:test";
import assert from "node:assert/strict";
import { claims, safeNext, suggestUsername, begin } from "../src/google.js";

const token = (c) => `x.${Buffer.from(JSON.stringify(c)).toString("base64url")}.y`;
const good = { aud: "client", iss: "https://accounts.google.com", exp: 2e9, sub: "123", email: "ana@example.com", email_verified: true, given_name: "Ana" };

test("an ID token for this client is accepted and an unverified email is dropped", () => {
  assert.deepEqual(claims(token(good), "client", 1e12), { sub: "123", email: "ana@example.com", name: "Ana" });
  assert.equal(claims(token({ ...good, email_verified: false }), "client", 1e12).email, null);
});

test("tokens for another client, issuer or an expired one are refused", () => {
  for (const bad of [{ aud: "other" }, { iss: "https://evil.example" }, { exp: 1 }]) assert.throws(() => claims(token({ ...good, ...bad }), "client", 1e12));
});

test("the return path stays on this site", () => {
  assert.equal(safeNext("/?party=ABCD#game/azul"), "/?party=ABCD#game/azul");
  for (const bad of ["//evil.example", "https://evil.example", null]) assert.equal(safeNext(bad), "/");
});

test("a suggested username is valid and avoids taken names", async () => {
  const taken = new Set(["Ana", "Ana2"]);
  assert.equal(await suggestUsername({ name: "Ana" }, async (n) => taken.has(n)), "Ana3");
  assert.equal(await suggestUsername({ name: "Zoë!!" }, async () => false), "Zoe");
  assert.equal(await suggestUsername({ name: "", email: "j@x.com" }, async () => false), "j__");
});

test("sign-in starts with PKCE and remembers where to come back", async () => {
  const res = await begin({ GOOGLE_CLIENT_ID: "client" }, new URL("http://localhost:8787/api/auth/google?next=%2F%3Fparty%3DABCD"));
  const to = new URL(res.headers.get("Location"));
  assert.equal(to.origin + to.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(to.searchParams.get("code_challenge_method"), "S256");
  assert.equal(to.searchParams.get("redirect_uri"), "http://localhost:8787/api/auth/google/callback");
  assert.match(res.headers.get("Set-Cookie"), /^g_oauth=[^.]+\.[^.]+\.%2F%3Fparty%3DABCD; Max-Age=600; Path=\/api\/auth\/google; HttpOnly/);
});
