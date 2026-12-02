import { Hono } from 'hono';
import { getDb } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';

export const wifiRoutes = new Hono();

wifiRoutes.use('*', requireAuth);

wifiRoutes.get('/', (c) => {
  const db = getDb();
  const role = c.get('role' as never) as string | undefined;
  const isAdmin = role === 'admin';

  const rows = db
    .prepare(
      `
      SELECT
        w.id,
        w.ssid,
        ${isAdmin ? 'w.password' : "'' AS password"},
        w.security_type,
        w.band,
        w.location,
        w.notes,
        w.is_available,
        w.created_at,
        w.updated_at,
        COUNT(d.id) AS device_count
      FROM wifi_networks w
      LEFT JOIN devices d ON d.wifi_id = w.id
      GROUP BY w.id
      ORDER BY w.ssid COLLATE NOCASE ASC
    `
    )
    .all();

  return c.json({ items: rows });
});

wifiRoutes.post('/', requireAdmin, async (c) => {
  const body = await c.req.json<{
    ssid?: string;
    password?: string;
    security_type?: string;
    band?: string;
    location?: string;
    notes?: string;
    is_available?: boolean | number;
  }>();

  const ssid = (body.ssid ?? '').trim();
  if (!ssid) {
    return c.json({ error: 'Wi-Fi SSID 不能为空' }, 400);
  }

  const securityType =
    body.security_type === 'WEP' || body.security_type === 'nopass'
      ? body.security_type
      : 'WPA';
  const band =
    body.band === '2.4G' || body.band === '5G' ? body.band : 'Dual';
  const password = securityType === 'nopass' ? '' : (body.password ?? '');
  const location = (body.location ?? '').trim();
  const notes = (body.notes ?? '').trim();
  const isAvailable =
    body.is_available === undefined ? 1 : body.is_available ? 1 : 0;

  const db = getDb();
  try {
    const result = db
      .prepare(
        `
        INSERT INTO wifi_networks (ssid, password, security_type, band, location, notes, is_available)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(ssid, password, securityType, band, location, notes, isAvailable);

    const created = db
      .prepare('SELECT *, 0 AS device_count FROM wifi_networks WHERE id = ?')
      .get(result.lastInsertRowid);
    return c.json({ item: created }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      return c.json({ error: `Wi-Fi "${ssid}" 已存在` }, 409);
    }
    throw err;
  }
});

wifiRoutes.put('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的 Wi-Fi ID' }, 400);

  const body = await c.req.json<{
    ssid?: string;
    password?: string;
    security_type?: string;
    band?: string;
    location?: string;
    notes?: string;
    is_available?: boolean | number;
  }>();

  const ssid = (body.ssid ?? '').trim();
  if (!ssid) {
    return c.json({ error: 'Wi-Fi SSID 不能为空' }, 400);
  }

  const securityType =
    body.security_type === 'WEP' || body.security_type === 'nopass'
      ? body.security_type
      : 'WPA';
  const band =
    body.band === '2.4G' || body.band === '5G' ? body.band : 'Dual';
  const password = securityType === 'nopass' ? '' : (body.password ?? '');
  const location = (body.location ?? '').trim();
  const notes = (body.notes ?? '').trim();
  const isAvailable =
    body.is_available === undefined ? 1 : body.is_available ? 1 : 0;

  const db = getDb();
  try {
    const result = db
      .prepare(
        `
        UPDATE wifi_networks
        SET ssid = ?, password = ?, security_type = ?, band = ?, location = ?, notes = ?, is_available = ?,
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `
      )
      .run(ssid, password, securityType, band, location, notes, isAvailable, id);

    if (result.changes === 0) {
      return c.json({ error: '未找到该 Wi-Fi 配置' }, 404);
    }

    const updated = db
      .prepare(
        `
        SELECT w.*, COUNT(d.id) AS device_count
        FROM wifi_networks w
        LEFT JOIN devices d ON d.wifi_id = w.id
        WHERE w.id = ?
        GROUP BY w.id
      `
      )
      .get(id);
    return c.json({ item: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      return c.json({ error: `Wi-Fi "${ssid}" 已存在` }, 409);
    }
    throw err;
  }
});

wifiRoutes.patch('/:id/availability', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的 Wi-Fi ID' }, 400);

  const body = await c.req.json<{ is_available?: boolean | number }>();
  const isAvailable = body.is_available ? 1 : 0;

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE wifi_networks SET is_available = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(isAvailable, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该 Wi-Fi 配置' }, 404);
  }

  const updated = db
    .prepare(
      `
      SELECT w.*, COUNT(d.id) AS device_count
      FROM wifi_networks w
      LEFT JOIN devices d ON d.wifi_id = w.id
      WHERE w.id = ?
      GROUP BY w.id
    `
    )
    .get(id);
  return c.json({ item: updated });
});

wifiRoutes.delete('/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的 Wi-Fi ID' }, 400);

  const db = getDb();
  const result = db.prepare('DELETE FROM wifi_networks WHERE id = ?').run(id);
  if (result.changes === 0) {
    return c.json({ error: '未找到该 Wi-Fi 配置' }, 404);
  }
  return c.json({ ok: true });
});
