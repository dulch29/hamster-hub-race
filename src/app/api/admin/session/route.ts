import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, SESSION_SECONDS, createAdminSession, hasAdminSession, isSameOrigin, matchesSecret } from "@/lib/admin-session";

const attempts = new Map<string, { count: number; expires: number }>();

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json({ authenticated: hasAdminSession(request) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const now = Date.now();
  for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
  const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const attempt = attempts.get(address) ?? { count: 0, expires: now + 60000 };
  if (attempt.count >= 5 || attempts.size > 10000) return NextResponse.json({ error: "Too many attempts. Try again in one minute." }, { status: 429 });
  attempt.count++;
  attempts.set(address, attempt);
  try {
    const configuredPin = process.env.ADMIN_PIN;
    if (!configuredPin) return NextResponse.json({ error: "Configure the server-only ADMIN_PIN" }, { status: 503 });
    const { pin } = await request.json();
    if (typeof pin !== "string" || !matchesSecret(pin, configuredPin)) {
      return NextResponse.json({ error: "Incorrect admin PIN" }, { status: 401 });
    }
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(ADMIN_COOKIE, createAdminSession(), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/admin", maxAge: SESSION_SECONDS,
    });
    attempts.delete(address);
    return response;
  } catch {
    return NextResponse.json({ error: "Unable to start admin session. Check server configuration." }, { status: 400 });
  }
}
