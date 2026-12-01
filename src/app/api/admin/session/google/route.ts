import { cookies } from "next/headers";
import { z } from "zod";
import { isAdminHost } from "@/lib/auth";
import { isAdminSameOrigin } from "@/lib/adminOrigin";
import { ADMIN_GOOGLE_COOKIE, ADMIN_GOOGLE_COOKIE_OPTIONS, ADMIN_GOOGLE_HEADERS, adminGoogleConfig, startAdminGoogle } from "@/lib/adminGoogleOAuth";
import { clientIp, enforceRateLimit } from "@/lib/rateLimit";
import { verifyTurnstile } from "@/lib/turnstile";

const input = z.object({
  turnstileToken: z.string().max(2048).optional(),
  next: z.string().max(1024).default("/admin"),
});
const reply = (body: object, status = 200) => Response.json(body, { status, headers: ADMIN_GOOGLE_HEADERS });

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!host || !isAdminHost(host)) return reply({ error: "找不到頁面" }, 404);
  if (!isAdminSameOrigin(request) || request.headers.get("origin") !== `https://${host}`) return reply({ error: "來源不符" }, 403);
  const config = adminGoogleConfig(host);
  if (!config) return reply({ error: "後台 Google 登入尚未啟用" }, 503);
  const limited = enforceRateLimit(`admin-login:ip:${clientIp(request)}`, 15, 5 * 60_000);
  if (limited) return limited;
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return reply({ error: "格式錯誤" }, 415);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "格式錯誤" }, 400);
  const { turnstileToken, next } = parsed.data;
  if (process.env.NODE_ENV === "production" && !(await verifyTurnstile(turnstileToken, "admin_login", request, host))) {
    return reply({ error: "安全驗證失敗，請再試一次" }, 403);
  }
  try {
    const { ticket, authorize } = await startAdminGoogle(config, next);
    (await cookies()).set(ADMIN_GOOGLE_COOKIE, ticket, ADMIN_GOOGLE_COOKIE_OPTIONS);
    return reply({ authorize });
  } catch {
    return reply({ error: "後台 Google 登入暫時無法使用" }, 503);
  }
}
