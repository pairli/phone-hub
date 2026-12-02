import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { config } from './env.js';
import { getDb } from './db.js';
import { authRoutes } from './routes/auth.js';
import { wifiRoutes } from './routes/wifi.js';
import { deviceRoutes } from './routes/devices.js';
import { rackRoutes } from './routes/racks.js';
import { backupRoutes } from './routes/backup.js';
import { requireAuth } from './auth.js';

// Ensure database is initialized on boot
getDb();

const app = new Hono();

app.onError((err, c) => {
  console.error('[API Error]', err);
  return c.json({ error: err.message || '服务器内部错误' }, 500);
});

app.get('/api/health', (c) => c.json({ status: 'ok', time: new Date().toISOString() }));

app.route('/api/auth', authRoutes);
app.route('/api/racks', rackRoutes);
app.route('/api/wifi', wifiRoutes);
app.route('/api/devices', deviceRoutes);
app.route('/api/backup', backupRoutes);

app.get('/api/stats', requireAuth, (c) => {
  const db = getDb();
  const deviceStats = db
    .prepare(
      `
      SELECT
        COUNT(*) AS total_devices,
        SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) AS online_devices,
        SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) AS offline_devices,
        SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END) AS maintenance_devices,
        SUM(CASE WHEN tonight_duty = 1 THEN 1 ELSE 0 END) AS tonight_duty_devices,
        SUM(CASE WHEN tonight_duty = 1 AND status = 'offline' THEN 1 ELSE 0 END) AS tonight_duty_offline,
        SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) AS overdue_devices,
        SUM(CASE WHEN is_damaged = 1 THEN 1 ELSE 0 END) AS damaged_devices
      FROM devices
    `
    )
    .get() as Record<string, number | null>;

  const rackStats = db
    .prepare('SELECT COUNT(*) AS total_racks, COALESCE(SUM(rows * cols), 0) AS total_slots FROM racks')
    .get() as { total_racks: number; total_slots: number };

  const wifiCount = (
    db.prepare('SELECT COUNT(*) AS count FROM wifi_networks').get() as { count: number }
  ).count;

  return c.json({
    total_devices: deviceStats.total_devices ?? 0,
    online_devices: deviceStats.online_devices ?? 0,
    offline_devices: deviceStats.offline_devices ?? 0,
    maintenance_devices: deviceStats.maintenance_devices ?? 0,
    tonight_duty_devices: deviceStats.tonight_duty_devices ?? 0,
    tonight_duty_offline: deviceStats.tonight_duty_offline ?? 0,
    overdue_devices: deviceStats.overdue_devices ?? 0,
    damaged_devices: deviceStats.damaged_devices ?? 0,
    total_racks: rackStats.total_racks ?? 0,
    total_slots: rackStats.total_slots ?? 0,
    total_wifi: wifiCount,
  });
});

// Serve built React SPA in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use('/assets/*', serveStatic({ root: './dist' }));
  app.use('/favicon.ico', serveStatic({ root: './dist' }));
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Not Found' }, 404);
    }
    const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    return c.html(indexHtml);
  });
}

console.log(`[Phone Hub] Starting server on http://0.0.0.0:${config.port}`);
console.log(`[Phone Hub] SQLite DB: ${config.dbPath}`);

serve({
  fetch: app.fetch,
  port: config.port,
  hostname: '0.0.0.0',
});
