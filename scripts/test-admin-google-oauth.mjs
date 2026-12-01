import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mock, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const host = "admin.example.test";
const origin = `https://${host}`;
const path = "/api/admin/session/google";
const sessionCookie = "__Host-oj_admin_session";
const clientId = "admin-oauth-test-client";
const users = new Map([
  ["linked-admin", { id: "admin-1", role: "ADMIN", sessionVersion: 2 }],
  ["linked-user", { id: "user-1", role: "USER", sessionVersion: 0 }],
]);
const jar = new Map();
const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
const jwk = { ...(await exportJWK(publicKey)), kid: "google-test" };
let exchangeCount = 0;
let tokenClaims;
let oauth;

Object.assign(process.env, {
  NODE_ENV: "production", AUTH_SECRET: "public-application-test-signing-secret", OFFLINE_MODE: "0",
  OJ_ADMIN_HOST: host, OJ_ADMIN_GOOGLE_ENABLED: "1", OJ_ADMIN_SESSION_SECRET: "isolated-admin-test-signing-secret",
  GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: "google-test-secret",
});
delete process.env.OJ_ADMIN_ACCESS_HASH;
mock.module("next/headers", { namedExports: {
  cookies: async () => ({
    get: (name) => jar.get(name),
    set: (name, value, options) => options.maxAge ? jar.set(name, { value, options }) : jar.delete(name),
  }),
  headers: async () => new Headers({ host }),
} });
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, {
  namedExports: { prisma: { user: { findUnique: async ({ where }) => users.get(where.googleId) } } },
});
mock.method(globalThis, "fetch", async (url, { body } = {}) => {
  switch (String(url)) {
    case "https://challenges.cloudflare.com/turnstile/v0/siteverify":
      return Response.json({ success: body.get("response") === "verified", action: "admin_login", hostname: host });
    case "https://www.googleapis.com/oauth2/v3/certs":
      return Response.json({ keys: [jwk] });
    case "https://oauth2.googleapis.com/token": {
      exchangeCount++;
      assert.equal(body.get("redirect_uri"), `${origin}${path}/callback`);
      assert.equal(createHash("sha256").update(body.get("code_verifier")).digest("base64url"), oauth.get("code_challenge"));
      const token = await new SignJWT({ nonce: oauth.get("nonce"), ...tokenClaims })
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setIssuedAt().setExpirationTime("1m").sign(privateKey);
      return Response.json({ id_token: token });
    }
    default: throw new Error(`Unexpected request: ${url}`);
  }
});
process.env.TURNSTILE_SECRET = "turnstile-test-secret";

const { POST } = await import("../src/app/api/admin/session/google/route.ts");
const { GET } = await import("../src/app/api/admin/session/google/callback/route.ts");
const { ADMIN_GOOGLE_COOKIE } = await import("../src/lib/adminGoogleOAuth.ts");

function start({ requestHost = host, requestOrigin = origin, turnstileToken = "verified", next } = {}) {
  return POST(new Request(`${origin}${path}`, { method: "POST", headers: {
    host: requestHost, origin: requestOrigin, "content-type": "application/json",
  }, body: JSON.stringify({ turnstileToken, next }) }));
}
async function begin(next) {
  const response = await start({ next });
  assert.equal(response.status, 200);
  const authorize = new URL((await response.json()).authorize);
  assert.equal(authorize.origin, "https://accounts.google.com");
  const cookie = jar.get(ADMIN_GOOGLE_COOKIE);
  assert.equal(cookie.options.sameSite, "lax");
  assert.equal(cookie.options.secure, true);
  oauth = authorize.searchParams;
}
function callback(state = oauth.get("state")) {
  const query = new URLSearchParams({ state, code: "google-test-code" });
  return GET(new Request(`${origin}${path}/callback?${query}`, { headers: { host } }));
}

test("the admin origin and Turnstile are required before starting OAuth", async () => {
  assert.equal((await start({ requestHost: "main.example.test" })).status, 404);
  assert.equal((await start({ requestOrigin: "https://main.example.test" })).status, 403);
  assert.equal((await start({ turnstileToken: "invalid" })).status, 403);
  assert.equal((await start({ turnstileToken: "" })).status, 403);
  assert.equal(jar.size, 0);
});

test("callbacks with missing, mismatched or tampered state do not contact Google", async () => {
  assert.equal((await callback("missing-ticket")).status, 303);
  await begin();
  assert.equal((await callback("unrelated-state")).status, 303);
  assert.equal(jar.has(ADMIN_GOOGLE_COOKIE), false);
  await begin();
  jar.get(ADMIN_GOOGLE_COOKIE).value += "invalid";
  assert.equal((await callback()).status, 303);
  assert.equal(exchangeCount, 0);
});

test("only a verified Google subject linked to a current admin gets a Strict admin cookie, without a passcode", async () => {
  const claims = { iss: "https://accounts.google.com", aud: clientId, sub: "linked-admin" };
  for (const override of [{ sub: "linked-user" }, { sub: "unknown" }, { aud: "wrong-client" }, { nonce: "wrong-nonce" }]) {
    await begin();
    tokenClaims = { ...claims, ...override };
    assert.equal((await callback()).status, 303);
    assert.equal(jar.has(sessionCookie), false);
  }

  await begin('/admin/users?q=1&sort=name#top');
  tokenClaims = claims;
  const response = await callback();
  assert.equal(response.status, 200);
  assert.match(await response.text(), /url=\/admin\/users\?q=1&amp;sort=name#top/);
  assert.equal(jar.has(ADMIN_GOOGLE_COOKIE), false);
  assert.equal(jar.get(sessionCookie).options.sameSite, "strict");
  assert.equal(jar.get(sessionCookie).options.secure, true);
  assert.equal(jar.has("oj_session"), false);
});
