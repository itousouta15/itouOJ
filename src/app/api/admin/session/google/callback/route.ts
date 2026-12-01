import { cookies } from "next/headers";
import { createAdminSession, isAdminHost } from "@/lib/auth";
import { ADMIN_GOOGLE_COOKIE, ADMIN_GOOGLE_COOKIE_OPTIONS, ADMIN_GOOGLE_HEADERS, adminGoogleConfig, adminGoogleDestination, googleAdminSubject, readAdminGoogleFlow } from "@/lib/adminGoogleOAuth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const host = request.headers.get("host");
  if (!host || !isAdminHost(host)) return new Response(null, { status: 404, headers: ADMIN_GOOGLE_HEADERS });
  const config = adminGoogleConfig(host);
  const cookiesStore = await cookies();
  const ticket = cookiesStore.get(ADMIN_GOOGLE_COOKIE)?.value;
  // Clear the browser's transaction cookie on all callback outcomes.
  cookiesStore.set(ADMIN_GOOGLE_COOKIE, "", { ...ADMIN_GOOGLE_COOKIE_OPTIONS, maxAge: 0 });
  let next = "/admin";
  const failure = () => {
    const login = new URL(`https://${host}/admin/login`);
    login.search = new URLSearchParams({ error: "google", next }).toString();
    return new Response(null, { status: 303, headers: { ...ADMIN_GOOGLE_HEADERS, Location: login.href } });
  };
  if (!config || !ticket) return failure();

  try {
    const { searchParams } = new URL(request.url);
    const flow = await readAdminGoogleFlow(ticket);
    if (searchParams.get("state") !== flow.state) return failure();
    next = adminGoogleDestination(flow.next);
    const code = searchParams.get("code");
    if (!code || searchParams.has("error")) return failure();
    const googleId = await googleAdminSubject(config, code, flow);
    const user = await prisma.user.findUnique({ where: { googleId }, select: { id: true, role: true, sessionVersion: true } });
    if (user?.role !== "ADMIN") return failure();
    await createAdminSession(user);
  } catch {
    return failure();
  }

  // Start a new same-site navigation so the Strict session cookie is sent.
  // A direct redirect from the cross-site callback can omit that cookie.
  const destination = next.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return new Response(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${destination}"><title>後台登入完成</title><a href="${destination}">前往後台</a></html>`, {
    headers: {
      ...ADMIN_GOOGLE_HEADERS, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
