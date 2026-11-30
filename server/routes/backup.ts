import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { config } from '../env.js';
import { closeDb, createHotBackup, getDb } from '../db.js';
import { requireAdmin } from '../auth.js';

export const backupRoutes = new Hono();

backupRoutes.use('*', requireAdmin);

const SQLITE_MAGIC = Buffer.from('SQLite format 3\0', 'ascii');
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

function formatTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

backupRoutes.get('/download', (c) => {
  const tmpFile = path.join(
    os.tmpdir(),
    `phone-hub-backup-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.db`
  );

  try {
    createHotBackup(tmpFile);
    const buffer = fs.readFileSync(tmpFile);
    const filename = `phone-hub-backup-${formatTimestamp()}.db`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/x-sqlite3',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } finally {
    if (fs.existsSync(tmpFile)) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    }
  }
});

backupRoutes.post('/restore', async (c) => {
  const formData = await c.req.formData();
  const file = formData.get('file');

  if (!file || typeof file === 'string') {
    return c.json({ error: '请上传 .db 数据库备份文件' }, 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length < 100 || buffer.length > MAX_UPLOAD_BYTES) {
    return c.json({ error: '备份文件大小异常（需大于 100 字节且小于 50 MB）' }, 400);
  }

  if (!buffer.subarray(0, 16).equals(SQLITE_MAGIC)) {
    return c.json({ error: '文件格式无效，请上传标准的 SQLite (.db) 备份文件' }, 400);
  }

  const tmpFile = path.join(
    os.tmpdir(),
    `phone-hub-restore-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.db`
  );

  try {
    fs.writeFileSync(tmpFile, buffer);

    // 1. Validate integrity & schema of uploaded DB before touching live DB
    let devicesCount = 0;
    let wifiCount = 0;
    let racksCount = 0;

    const testDb = new DatabaseSync(tmpFile, { readOnly: true });
    try {
      const check = testDb.prepare('PRAGMA integrity_check').get() as
        | { integrity_check?: string }
        | undefined;
      if (check?.integrity_check !== 'ok') {
        return c.json({ error: '数据库完整性校验失败，文件可能已损坏' }, 400);
      }

      const tables = (
        testDb
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as { name: string }[]
      ).map((t) => t.name);
      const tableSet = new Set(tables);

      if (!tableSet.has('devices') || !tableSet.has('wifi_networks')) {
        return c.json(
          { error: '该数据库缺少 Phone Hub 核心表（devices / wifi_networks）' },
          400
        );
      }

      devicesCount = (
        testDb.prepare('SELECT COUNT(*) AS count FROM devices').get() as { count: number }
      ).count;
      wifiCount = (
        testDb.prepare('SELECT COUNT(*) AS count FROM wifi_networks').get() as {
          count: number;
        }
      ).count;
      racksCount = tableSet.has('racks')
        ? (
            testDb.prepare('SELECT COUNT(*) AS count FROM racks').get() as {
              count: number;
            }
          ).count
        : 1;
    } finally {
      testDb.close();
    }

    // 2. Auto-save a safety snapshot of current live DB before overwriting
    const safetyBackupName = `pre-restore-${formatTimestamp()}.db`;
    const safetyBackupPath = path.join(path.dirname(config.dbPath), safetyBackupName);
    try {
      createHotBackup(safetyBackupPath);
    } catch (err) {
      console.error('[Backup] Failed to create pre-restore snapshot:', err);
    }

    // 3. Close live DB, remove WAL/SHM sidecars, copy validated DB, and reopen cleanly
    closeDb();

    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${config.dbPath}${suffix}`;
      if (fs.existsSync(sidecar)) {
        fs.unlinkSync(sidecar);
      }
    }

    fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    fs.copyFileSync(tmpFile, config.dbPath);

    // Reopen and run any safe schema migrations on older backups
    getDb();

    return c.json({
      ok: true,
      devicesCount,
      wifiCount,
      racksCount,
      safetyBackup: safetyBackupName,
    });
  } catch (err) {
    // Ensure DB stays usable if anything failed mid-way
    try {
      getDb();
    } catch {
      // ignore
    }
    const msg = err instanceof Error ? err.message : '数据库恢复失败';
    return c.json({ error: msg }, 400);
  } finally {
    if (fs.existsSync(tmpFile)) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }
});
