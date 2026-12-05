import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ADMIN_COOKIE, createAdminSession, hasAdminSession } from "./admin-session";

beforeEach(() => vi.stubEnv("ADMIN_SESSION_SECRET", "test-session-secret-with-at-least-32-characters"));
afterEach(() => vi.unstubAllEnvs());

function request(token?: string) {
  return new NextRequest("http://localhost/api/admin/adjustments", {
    headers: token ? { cookie: `${ADMIN_COOKIE}=${token}` } : {},
  });
}

describe("admin session validation", () => {
  it("accepts a signed live session", () => {
    expect(hasAdminSession(request(createAdminSession()))).toBe(true);
  });
  it("rejects absent, tampered, and expired sessions", () => {
    const token = createAdminSession();
    const [expiry, signature] = token.split(".");
    expect(hasAdminSession(request())).toBe(false);
    expect(hasAdminSession(request(`${Number(expiry) + 1}.${signature}`))).toBe(false);
    expect(hasAdminSession(request(`${token}extra`))).toBe(false);
    expect(hasAdminSession(request(createAdminSession(0)))).toBe(false);
  });
  it("requires a strong configured session secret", () => {
    vi.stubEnv("ADMIN_SESSION_SECRET", "short");
    expect(() => createAdminSession()).toThrow();
  });
});
