import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const adminHost = process.env.OJ_ADMIN_HOST;
  if (adminHost && request.headers.get("host") === adminHost &&
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.headers.get("origin") !== `https://${adminHost}`) {
    return NextResponse.json({ error: "來源不符" }, {
      status: 403, headers: { "Cache-Control": "private, no-store" },
    });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*"] };
