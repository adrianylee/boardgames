// Sign in with Google: the OAuth 2.0 authorization-code flow with PKCE. The ID token arrives straight from Google's
// token endpoint over TLS, so its claims are checked (audience, issuer, expiry) but its signature need not be.
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const COOKIE = "g_oauth";

export const configured = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const redirectUri = (url) => `${url.origin}/api/auth/google/callback`;
const cookieAttrs = (url) => `Path=/api/auth/google; HttpOnly; SameSite=Lax${url.protocol === "https:" ? "; Secure" : ""}`;

export async function begin(env, url) {
  const state = random(16), verifier = random(32);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const next = safeNext(url.searchParams.get("next"));
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(url), response_type: "code", scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" });
  return new Response(null, { status: 302, headers: { Location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, "Set-Cookie": `${COOKIE}=${state}.${verifier}.${encodeURIComponent(next)}; Max-Age=600; ${cookieAttrs(url)}` } });
}

// Returns the verified Google identity { sub, email, name } and where to send the user afterwards.
export async function finish(env, req, url) {
  const raw = (req.headers.get("Cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";
  const [state, verifier, next] = raw.split(".");
  if (!state || state !== url.searchParams.get("state")) throw Error("Google sign-in expired. Please try again.");
  if (url.searchParams.get("error")) throw Error("Google sign-in was cancelled.");
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: url.searchParams.get("code") ?? "", client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri(url), grant_type: "authorization_code", code_verifier: verifier }) });
  const tokens = await res.json().catch(() => ({}));
  if (!res.ok || !tokens.id_token) throw Error("Google did not accept the sign-in. Please try again.");
  return { identity: claims(tokens.id_token, env.GOOGLE_CLIENT_ID), next: safeNext(decodeURIComponent(next ?? "")) , clear: `${COOKIE}=; Max-Age=0; ${cookieAttrs(url)}` };
}

export function claims(idToken, clientId, now = Date.now()) {
  const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0))));
  if (c.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(c.iss) || !(c.exp * 1000 > now) || !c.sub) throw Error("Google sign-in could not be verified.");
  return { sub: String(c.sub), email: c.email_verified ? c.email ?? null : null, name: c.given_name || c.name || "" };
}

// Only same-site paths, so the round trip cannot be used to bounce someone to another site.
export const safeNext = (n) => (typeof n === "string" && /^\/(?!\/)/.test(n) ? n : "/");

// A first username from the Google name (or the email's first part), made valid and unique; the player can change it.
export async function suggestUsername(identity, taken) {
  const base = (identity.name || identity.email?.split("@")[0] || "player").normalize("NFKD").replace(/[^A-Za-z0-9_ .-]/g, "").replace(/\s+/g, " ").trim().replace(/^[ .-]+|[ .-]+$/g, "").slice(0, 16) || "player";
  const padded = base.length < 3 ? `${base}${"_".repeat(3 - base.length)}` : base;
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? padded : `${padded}${n}`;
    if (!(await taken(name))) return name;
  }
  return `player${random(4).replace(/[^A-Za-z0-9]/g, "")}`;
}
