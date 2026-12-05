import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const ADMIN_COOKIE = "hamster_admin";
export const SESSION_SECONDS = 8 * 60 * 60;

function secret(): string {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("Configure ADMIN_SESSION_SECRET with at least 32 characters");
  return value;
}

export function matchesSecret(actual: string, expected: string): boolean {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createAdminSession(now = Date.now()): string {
  const expires = String(now + SESSION_SECONDS * 1000);
  const signature = createHmac("sha256", secret()).update(expires).digest("hex");
  return `${expires}.${signature}`;
}

export function hasAdminSession(request: NextRequest): boolean {
  const token = request.cookies.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  const [expires, signature, extra] = token.split(".");
  if (extra || !signature || !Number.isFinite(Number(expires)) || Number(expires) <= Date.now()) return false;
  const expected = createHmac("sha256", secret()).update(expires).digest("hex");
  return matchesSecret(signature, expected);
}

export function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === request.nextUrl.origin;
}

export function adminDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configure the server Supabase service role key");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
