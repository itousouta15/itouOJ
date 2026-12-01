import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { adminSigningKey } from "@/lib/auth";
import { GOOGLE_AUTH_URL, GOOGLE_TOKEN_URL, googleConfigured } from "@/lib/googleOAuth";

export const ADMIN_GOOGLE_PATH = "/api/admin/session/google";
export const ADMIN_GOOGLE_COOKIE = "__Host-oj_admin_google";
export const ADMIN_GOOGLE_COOKIE_OPTIONS = {
  httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 300,
} as const;
export const ADMIN_GOOGLE_HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

const audience = "itouoj-admin-google-flow";
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const random = () => randomBytes(32).toString("base64url");
const binding = z.string().regex(/^[\w-]{43}$/);
const flowSchema = z.object({ state: binding, verifier: binding, nonce: binding, next: z.string() });

export function adminGoogleConfig(host: string) {
  if (process.env.OJ_ADMIN_GOOGLE_ENABLED !== "1" || !googleConfigured()) return null;
  return {
    origin: `https://${host}`,
    redirectUri: `https://${host}${ADMIN_GOOGLE_PATH}/callback`,
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
  };
}
type GoogleConfig = NonNullable<ReturnType<typeof adminGoogleConfig>>;

export function adminGoogleDestination(next: string) {
  if (next.length > 1024 || !/^\/admin(?:[/?#]|$)/.test(next) || /[\\\u0000-\u0020\u007f]/u.test(next)) return "/admin";
  const url = new URL(next, "https://admin.invalid");
  if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) return "/admin";
  if (/^\/admin\/login\/?$/.test(url.pathname)) return "/admin";
  return `${url.pathname}${url.search}${url.hash}`;
}

export async function startAdminGoogle(config: GoogleConfig, next: string) {
  const flow = { state: random(), verifier: random(), nonce: random(), next: adminGoogleDestination(next) };
  const ticket = await new SignJWT(flow).setProtectedHeader({ alg: "HS256" })
    .setAudience(audience).setExpirationTime(`${ADMIN_GOOGLE_COOKIE_OPTIONS.maxAge}s`).sign(adminSigningKey());
  const authorize = new URL(GOOGLE_AUTH_URL);
  authorize.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", scope: "openid",
    state: flow.state, nonce: flow.nonce, prompt: "select_account",
    code_challenge_method: "S256", code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
  }).toString();
  return { ticket, authorize: authorize.href };
}

export async function readAdminGoogleFlow(ticket: string) {
  const { payload } = await jwtVerify(ticket, adminSigningKey(), {
    algorithms: ["HS256"], audience, requiredClaims: ["exp"],
  });
  return flowSchema.parse(payload);
}

export async function googleAdminSubject(config: GoogleConfig, code: string, flow: z.infer<typeof flowSchema>) {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri,
      grant_type: "authorization_code", code_verifier: flow.verifier,
    }),
  });
  if (!response.ok) throw new Error("Google admin token exchange failed");
  const { id_token: idToken } = await response.json();
  if (typeof idToken !== "string") throw new Error("Google admin ID token missing");
  const { payload } = await jwtVerify(idToken, googleKeys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"], audience: config.clientId,
    algorithms: ["RS256"], requiredClaims: ["sub", "exp", "iat", "nonce"],
  });
  const multipleAudiences = Array.isArray(payload.aud) && payload.aud.length > 1;
  if (!payload.sub || payload.nonce !== flow.nonce ||
      ((multipleAudiences || payload.azp !== undefined) && payload.azp !== config.clientId)) {
    throw new Error("Google admin identity mismatch");
  }
  return payload.sub;
}
