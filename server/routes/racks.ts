import { Hono } from 'hono';
import { getDb } from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';

export const rackRoutes = new Hono();

rackRoutes.use('*', requireAuth);

rackRoutes.get('/', (c) => {
  const db = getDb();
  const items = db
    .prepare(
      `
      SELECT
        r.id,
        r.name,
        r.rows,
        r.cols,
        r.notes,
        r.created_at,
        r.updated_at,
        COUNT(d.id) AS device_count,
        SUM(CASE WHEN d.status = 'offline' THEN 1 ELSE 0 END) AS offline_count
      FROM racks r
      LEFT JOIN devices d ON d.rack_name = r.name
      GROUP BY r.id
      ORDER BY r.id ASC
    `
    )
    .all();

  return c.json({ items });
});

rackRoutes.post('/', requireAdmin, async (c) => {
  const body = await c.req.json<{
    name?: string;
    rows?: number;
    cols?: number;
    notes?: string;
  }>();

  const name = (body.name ?? '').trim();
  if (!name) return c.json({ error: '机架名称不能为空' }, 400);

  const rows = Math.min(20, Math.max(1, Number(body.rows) || 5));
  const cols = Math.min(24, Math.max(1, Number(body.cols) || 9));
  const notes = (body.notes ?? '').trim();

  const db = getDb();
  try {
    const result = db
      .prepare('INSERT INTO racks (name, rows, cols, notes) VALUES (?, ?, ?, ?)')
      .run(name, rows, cols, notes);
    const created = db
      .prepare('SELECT *, 0 AS device_count, 0 AS offline_count FROM racks WHERE id = ?')
      .get(result.lastInsertRowid);
    return c.json({ item: created }, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return c.json({ error: `机架「${name}」已存在` }, 409);
    }
    throw err;
  }
});

rackRoutes.put('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的机架 ID' }, 400);

  const body = await c.req.json<{
    name?: string;
    rows?: number;
    cols?: number;
    notes?: string;
  }>();

  const name = (body.name ?? '').trim();
  if (!name) return c.json({ error: '机架名称不能为空' }, 400);

  const rows = Math.min(20, Math.max(1, Number(body.rows) || 5));
  const cols = Math.min(24, Math.max(1, Number(body.cols) || 9));
  const notes = (body.notes ?? '').trim();

  const db = getDb();
  const existing = db.prepare('SELECT name FROM racks WHERE id = ?').get(id) as
    | { name: string }
    | undefined;
  if (!existing) return c.json({ error: '未找到该机架' }, 404);

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE racks SET name = ?, rows = ?, cols = ?, notes = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    ).run(name, rows, cols, notes, id);

    if (existing.name !== name) {
      db.prepare('UPDATE devices SET rack_name = ? WHERE rack_name = ?').run(
        name,
        existing.name
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return c.json({ error: `机架「${name}」已存在` }, 409);
    }
    throw err;
  }

  const updated = db
    .prepare(
      `
      SELECT r.*, COUNT(d.id) AS device_count,
             SUM(CASE WHEN d.status = 'offline' THEN 1 ELSE 0 END) AS offline_count
      FROM racks r
      LEFT JOIN devices d ON d.rack_name = r.name
      WHERE r.id = ?
      GROUP BY r.id
    `
    )
    .get(id);
  return c.json({ item: updated });
});

rackRoutes.delete('/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的机架 ID' }, 400);

  const db = getDb();
  const rack = db.prepare('SELECT name FROM racks WHERE id = ?').get(id) as
    | { name: string }
    | undefined;
  if (!rack) return c.json({ error: '未找到该机架' }, 404);

  const deviceCount = (
    db
      .prepare('SELECT COUNT(*) AS count FROM devices WHERE rack_name = ?')
      .get(rack.name) as { count: number }
  ).count;

  if (deviceCount > 0) {
    return c.json(
      { error: `该机架下还有 ${deviceCount} 台手机，请先迁移或删除设备后再删除机架` },
      400
    );
  }

  db.prepare('DELETE FROM racks WHERE id = ?').run(id);
  return c.json({ ok: true });
});
