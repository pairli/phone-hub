import crypto from 'node:crypto';
import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { config } from './env.js';

export type UserRole = 'viewer' | 'admin';

export interface SessionPayload {
  role: UserRole;
  exp: number;
}

const COOKIE_NAME = 'phone_hub_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    // Still run timingSafeEqual on equal-length dummy buffer to avoid timing leaks
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPasscode(passcode: string): UserRole | null {
  if (!passcode) return null;
  if (safeEqual(passcode, config.adminPassword)) return 'admin';
  if (safeEqual(passcode, config.viewerPassword)) return 'viewer';
  return null;
}

function sign(data: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(data)
    .digest('base64url');
}

export function createSessionToken(role: UserRole): string {
  const payload: SessionPayload = {
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = sign(encoded);
  if (!safeEqual(signature, expected)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as SessionPayload;
    if (
      (parsed.role !== 'admin' && parsed.role !== 'viewer') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(c: Context, role: UserRole) {
  const token = createSessionToken(role);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, COOKIE_NAME, { path: '/' });
}

export function getSessionFromContext(c: Context): SessionPayload | null {
  const token = getCookie(c, COOKIE_NAME);
  return verifySessionToken(token);
}

export async function requireAuth(c: Context, next: Next) {
  const session = getSessionFromContext(c);
  if (!session) {
    return c.json({ error: '请先输入访问口令登录' }, 401);
  }
  c.set('role', session.role);
  await next();
}

export async function requireAdmin(c: Context, next: Next) {
  const session = getSessionFromContext(c);
  if (!session) {
    return c.json({ error: '请先输入访问口令登录' }, 401);
  }
  if (session.role !== 'admin') {
    return c.json({ error: '当前为只读模式，需要管理员口令才能执行此操作' }, 403);
  }
  c.set('role', session.role);
  await next();
}
