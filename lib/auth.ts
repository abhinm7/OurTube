import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "ourtube_admin_session";
export const USER_COOKIE_NAME = "gouthamflix_user_session";
export const VISITOR_COOKIE_NAME = "gf_visitor_id";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getAdminEmail(): string {
  return process.env.ADMIN_EMAIL || "admin";
}

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin";
}

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SECRET ||
    process.env.SESSION_SECRET ||
    "ourtube-zero-budget-admin-secret-v1"
  );
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const expectedEmail = getAdminEmail();
  const expectedPassword = getAdminPassword();
  return safeEqual(email.trim(), expectedEmail) && safeEqual(password, expectedPassword);
}

function signPayload(data: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifySignedToken<T extends { exp?: number }>(
  token: string | undefined | null
): T | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf-8")
    ) as T;
    if (typeof parsed.exp !== "number" || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionToken(): string {
  return signPayload({
    sub: "admin",
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  });
}

export function verifySessionToken(token: string | undefined | null): boolean {
  const parsed = verifySignedToken<{ sub?: string; exp?: number }>(token);
  return parsed?.sub === "admin";
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function createUserSessionToken(userId: string): string {
  return signPayload({
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  });
}

export function verifyUserSessionToken(
  token: string | undefined | null
): string | null {
  const parsed = verifySignedToken<{ uid?: string; exp?: number }>(token);
  return typeof parsed?.uid === "string" && parsed.uid ? parsed.uid : null;
}

export async function getAuthenticatedUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(USER_COOKIE_NAME)?.value;
  return verifyUserSessionToken(token);
}

export async function getCurrentActor(): Promise<{
  actorId: string | null;
  userId: string | null;
  visitorId: string | null;
}> {
  const cookieStore = await cookies();
  const userId = verifyUserSessionToken(
    cookieStore.get(USER_COOKIE_NAME)?.value
  );
  const visitorId = cookieStore.get(VISITOR_COOKIE_NAME)?.value || null;
  if (userId) {
    return { actorId: `user:${userId}`, userId, visitorId };
  }
  if (visitorId) {
    return { actorId: `anon:${visitorId}`, userId: null, visitorId };
  }
  return { actorId: null, userId: null, visitorId: null };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString("hex");
  return safeEqual(derivedHex, expectedHex);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}
