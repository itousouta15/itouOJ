import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";

const DEV_SECRET = "dev-secret-please-change";

// production 沒設 AUTH_SECRET 就直接讓啟動失敗：用預設值上線等於所有人的
// session 都能被偽造。next build 階段還拿不到 runtime 環境變數，所以跳過。
function resolveSecret(): Uint8Array {
  const fromEnv = process.env.AUTH_SECRET;
  if (fromEnv) return new TextEncoder().encode(fromEnv);
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return new TextEncoder().encode(DEV_SECRET);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET 未設定：production 環境必須設定 AUTH_SECRET 才能啟動"
    );
  }
  return new TextEncoder().encode(DEV_SECRET);
}

const secret = resolveSecret();
export function adminSigningKey() {
  const key = process.env.OJ_ADMIN_SESSION_SECRET;
  if (!key || key.length < 32 || key === process.env.AUTH_SECRET) throw new Error("後台簽署金鑰尚未正確設定");
  return new TextEncoder().encode(key);
}
const COOKIE_NAME = "oj_session";
const ADMIN_COOKIE = "__Host-oj_admin_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 天
const ADMIN_MAX_AGE = 4 * 60 * 60;

export function isAdminHost(host: string | null) {
  return !!process.env.OJ_ADMIN_HOST && host === process.env.OJ_ADMIN_HOST;
}

export interface Session {
  userId: string;
  username: string;
  role: string;
  canSignInToAdmin?: boolean;
}

export async function createAdminSession(user: { id: string; sessionVersion: number }) {
  const token = await new SignJWT({ userId: user.id, sessionVersion: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("itouoj-admin")
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_MAX_AGE}s`)
    .sign(adminSigningKey());
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true, sameSite: "strict", secure: true, maxAge: ADMIN_MAX_AGE, path: "/",
  });
}

export async function destroyAdminSession() {
  (await cookies()).set(ADMIN_COOKIE, "", { secure: true, httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
}

export async function createSession(session: Session) {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { sessionVersion: true },
  });
  if (!user) throw new Error("使用者不存在");
  const token = await new SignJWT({ ...session, sessionVersion: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "1",
    maxAge: MAX_AGE,
    path: "/",
  });
}

// 離線收件程式用的 token，不透過 cookie 發放。有效期 30 天，比網頁 session
// 長——賽前一週設定好機器後可能就沒網路了，過期會沒辦法重新登入。
export async function createDesktopToken(session: Session): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { sessionVersion: true },
  });
  if (!user) throw new Error("使用者不存在");
  return new SignJWT({ ...session, sessionVersion: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${60 * 60 * 24 * 30}s`) // 30 天
    .sign(secret);
}

// cache()：layout（Navbar/BottomNav）與 page 常在同一請求各呼叫一次，
// 包起來讓同一請求內只驗一次 JWT。
async function loadSession(keepMainHostAdmin: boolean): Promise<Session | null> {
  const cookieStore = await cookies();
  const isolated = !!process.env.OJ_ADMIN_HOST;
  const adminHost = isolated && isAdminHost((await headers()).get("host"));
  const requireAdminHost =
    isolated && process.env.OJ_ADMIN_REQUIRE_HOST === "1" && !keepMainHostAdmin;
  const token = cookieStore.get(adminHost ? ADMIN_COOKIE : COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, adminHost ? adminSigningKey() : secret, {
      algorithms: ["HS256"], ...(adminHost && { audience: "itouoj-admin" }),
    });
    if (!adminHost && payload.aud !== undefined) return null;
    if (typeof payload.userId !== "string") return null;
    // Roles are mutable server state. Loading the account also invalidates
    // tokens belonging to deleted users immediately.
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, username: true, role: true, sessionVersion: true },
    });
    // 舊 JWT 尚未帶 sessionVersion，migration 前的帳號一律是 version 0；
    // 這樣不用強制全站登出，但重設密碼遞增 version 後仍能使舊 session 失效。
    const sessionVersion =
      typeof payload.sessionVersion === "number" ? payload.sessionVersion : 0;
    if (!user || sessionVersion !== user.sessionVersion || (adminHost && user.role !== "ADMIN")) return null;
    return {
      userId: user.id,
      username: user.username,
      role: requireAdminHost && !adminHost && user.role === "ADMIN" ? "USER" : user.role,
      ...(requireAdminHost && !adminHost && user.role === "ADMIN" && { canSignInToAdmin: true }),
    };
  } catch {
    return null;
  }
}

export const getSession = cache(() => loadSession(false));

// 只給「AI 提交分析」使用：主站（oj）上的管理員保留 ADMIN 角色，其他功能仍用 getSession，
// 照舊在 OJ_ADMIN_REQUIRE_HOST=1 時把主站上的管理員降為一般使用者。
export const getAnalysisSession = cache(() => loadSession(true));

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
