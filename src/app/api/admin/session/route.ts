import bcrypt from "bcryptjs";
import { z } from "zod";
import { createAdminSession, destroyAdminSession, getSession, isAdminHost } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { clientIp, enforceRateLimit } from "@/lib/rateLimit";
import { verifyTurnstile } from "@/lib/turnstile";

const input = z.object({ username: z.string().min(1).max(128), password: z.string().min(1).max(256), accessCode: z.string().min(1).max(128),
  turnstileToken: z.string().max(2048).optional() })
  .refine(({ accessCode }) => Buffer.byteLength(accessCode, "utf8") <= 72);
const dummyHash = bcrypt.hashSync("not a valid administrator password", 10);
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function trustedOrigin(request: Request) {
  const host = request.headers.get("host");
  return isAdminHost(host) && request.headers.get("origin") === `https://${host}`;
}

export async function GET(request: Request) {
  if (!isAdminHost(request.headers.get("host"))) return reply({ error: "找不到頁面" }, 404);
  const session = await getSession();
  return session?.role === "ADMIN" ? reply({ role: "ADMIN" }) : reply({ error: "請先登入" }, 401);
}

export async function POST(request: Request) {
  if (!trustedOrigin(request)) return reply({ error: "來源不符" }, 403);
  const limited = enforceRateLimit(`admin-login:ip:${clientIp(request)}`, 15, 5 * 60_000);
  if (limited) return limited;
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return reply({ error: "格式錯誤" }, 415);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "請輸入帳號與密碼" }, 400);
  const { username, password, accessCode, turnstileToken } = parsed.data;
  const accountLimited = enforceRateLimit(`admin-login:account:${username.toLowerCase()}`, 10, 5 * 60_000);
  if (accountLimited) return accountLimited;
  const accessHash = process.env.OJ_ADMIN_ACCESS_HASH;
  if (!accessHash || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(accessHash)) return reply({ error: "後台登入尚未設定" }, 503);
  if (process.env.NODE_ENV === "production" && !(await verifyTurnstile(turnstileToken, "admin_login", request, process.env.OJ_ADMIN_HOST))) {
    return reply({ error: "安全驗證失敗，請再試一次" }, 403);
  }
  const user = await prisma.user.findUnique({ where: { username }, select: {
    id: true, passwordHash: true, role: true, sessionVersion: true,
  } });
  const [matches, accessMatches] = await Promise.all([
    bcrypt.compare(password, user?.passwordHash ?? dummyHash),
    bcrypt.compare(accessCode, accessHash),
  ]);
  if (!user?.passwordHash || user.role !== "ADMIN" || !matches || !accessMatches) return reply({ error: "登入資料不正確" }, 401);
  await createAdminSession(user);
  return reply({ ok: true });
}

export async function DELETE(request: Request) {
  if (!trustedOrigin(request)) return reply({ error: "來源不符" }, 403);
  await destroyAdminSession();
  return reply({ ok: true });
}
