import { Hono } from 'hono';
import {
  clearSessionCookie,
  getSessionFromContext,
  setSessionCookie,
  verifyPasscode,
} from '../auth.js';

export const authRoutes = new Hono();

authRoutes.get('/me', (c) => {
  const session = getSessionFromContext(c);
  if (!session) {
    return c.json({ authenticated: false, role: null });
  }
  return c.json({ authenticated: true, role: session.role });
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json<{ passcode?: string }>().catch(() => ({ passcode: '' }));
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

  const role = verifyPasscode(passcode);
  if (!role) {
    return c.json({ error: '口令错误，请检查只读口令或管理员口令' }, 401);
  }

  setSessionCookie(c, role);
  return c.json({ authenticated: true, role });
});

authRoutes.post('/logout', (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});
