import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './env.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(config.dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS racks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      rows INTEGER NOT NULL DEFAULT 5 CHECK (rows >= 1 AND rows <= 20),
      cols INTEGER NOT NULL DEFAULT 9 CHECK (cols >= 1 AND cols <= 24),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS wifi_networks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ssid TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL DEFAULT '',
      security_type TEXT NOT NULL DEFAULT 'WPA' CHECK (security_type IN ('WPA', 'WEP', 'nopass')),
      band TEXT NOT NULL DEFAULT 'Dual' CHECK (band IN ('2.4G', '5G', 'Dual')),
      location TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_code TEXT NOT NULL UNIQUE,
      phone_number TEXT NOT NULL DEFAULT '',
      lock_passcode TEXT NOT NULL DEFAULT '',
      carrier TEXT NOT NULL DEFAULT '',
      plan_info TEXT NOT NULL DEFAULT '',
      balance TEXT NOT NULL DEFAULT '',
      renewal_date TEXT NOT NULL DEFAULT '',
      rack_name TEXT NOT NULL DEFAULT '1号手机架',
      shelf_slot TEXT NOT NULL DEFAULT '',
      row_index INTEGER,
      col_index INTEGER,
      wifi_id INTEGER REFERENCES wifi_networks(id) ON DELETE SET NULL,
      model TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline', 'maintenance')),
      tonight_duty INTEGER NOT NULL DEFAULT 0,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      is_damaged INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_devices_rack ON devices(rack_name);
    CREATE INDEX IF NOT EXISTS idx_devices_wifi ON devices(wifi_id);
    CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
    CREATE INDEX IF NOT EXISTS idx_devices_pos ON devices(rack_name, row_index, col_index);
  `);

  // Safe schema upgrade if an older DB file existed without row_index/col_index
  const columns = db.prepare('PRAGMA table_info(devices)').all() as { name: string }[];
  const colNames = new Set(columns.map((c) => c.name));
  if (!colNames.has('row_index')) {
    db.exec('ALTER TABLE devices ADD COLUMN row_index INTEGER');
  }
  if (!colNames.has('col_index')) {
    db.exec('ALTER TABLE devices ADD COLUMN col_index INTEGER');
  }
  if (!colNames.has('tonight_duty')) {
    db.exec('ALTER TABLE devices ADD COLUMN tonight_duty INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('lock_passcode')) {
    db.exec("ALTER TABLE devices ADD COLUMN lock_passcode TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('carrier')) {
    db.exec("ALTER TABLE devices ADD COLUMN carrier TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('plan_info')) {
    db.exec("ALTER TABLE devices ADD COLUMN plan_info TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('balance')) {
    db.exec("ALTER TABLE devices ADD COLUMN balance TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('renewal_date')) {
    db.exec("ALTER TABLE devices ADD COLUMN renewal_date TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('is_overdue')) {
    db.exec('ALTER TABLE devices ADD COLUMN is_overdue INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('is_damaged')) {
    db.exec('ALTER TABLE devices ADD COLUMN is_damaged INTEGER NOT NULL DEFAULT 0');
  }

  const wifiCols = db.prepare('PRAGMA table_info(wifi_networks)').all() as { name: string }[];
  const wifiColNames = new Set(wifiCols.map((c) => c.name));
  if (!wifiColNames.has('is_available')) {
    db.exec('ALTER TABLE wifi_networks ADD COLUMN is_available INTEGER NOT NULL DEFAULT 1');
  }

  // Ensure at least one default rack exists if racks table is empty
  const rackCount = (
    db.prepare('SELECT COUNT(*) AS count FROM racks').get() as { count: number }
  ).count;
  if (rackCount === 0) {
    db.prepare(
      `INSERT INTO racks (name, rows, cols, notes) VALUES ('1号手机架', 5, 9, '5排 × 9列 实物标准机架')`
    ).run();
  }

  if (config.seedDemoData) {
    seedIfEmpty(db);
  }

  dbInstance = db;
  return db;
}

export function closeDb() {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close errors
    }
    dbInstance = null;
  }
}

export function createHotBackup(destPath: string) {
  const db = getDb();
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  if (fs.existsSync(destPath)) {
    fs.unlinkSync(destPath);
  }
  const escaped = destPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
}

export function ensureRackExists(db: DatabaseSync, rackName: string) {
  const trimmed = rackName.trim();
  if (!trimmed) return;
  db.prepare(
    `INSERT OR IGNORE INTO racks (name, rows, cols, notes) VALUES (?, 5, 9, '')`
  ).run(trimmed);
}

export function formatSlotLabel(
  rowIndex: number | null | undefined,
  colIndex: number | null | undefined,
  fallback = ''
): string {
  if (rowIndex && colIndex) {
    return `${rowIndex}排-${String(colIndex).padStart(2, '0')}`;
  }
  return fallback;
}

export function parseSlotCoords(
  shelfSlot: string
): { row_index: number | null; col_index: number | null } {
  const match = shelfSlot.trim().match(/(\d+)\s*[排层rR\-_,./]+\s*(\d+)/);
  if (!match) return { row_index: null, col_index: null };
  const r = Number(match[1]);
  const c = Number(match[2]);
  if (Number.isInteger(r) && Number.isInteger(c) && r >= 1 && c >= 1) {
    return { row_index: r, col_index: c };
  }
  return { row_index: null, col_index: null };
}

function seedIfEmpty(db: DatabaseSync) {
  const wifiCount = (
    db.prepare('SELECT COUNT(*) as count FROM wifi_networks').get() as { count: number }
  ).count;
  const deviceCount = (
    db.prepare('SELECT COUNT(*) as count FROM devices').get() as { count: number }
  ).count;

  if (wifiCount > 0 || deviceCount > 0) return;

  const insertWifi = db.prepare(`
    INSERT INTO wifi_networks (ssid, password, security_type, band, location, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const w1 = insertWifi.run(
    'Rack-AP-01-5G',
    'Rack#2026!A1',
    'WPA',
    '5G',
    '1号架顶部主路由器',
    '1-2排优先连接，5G高速稳定'
  ).lastInsertRowid;

  const w2 = insertWifi.run(
    'Rack-AP-02-2.4G',
    'Rack#2026!B2',
    'WPA',
    '2.4G',
    '1号架左侧吸顶 AP',
    '3-5排及老机型推荐连接'
  ).lastInsertRowid;

  const w3 = insertWifi.run(
    'Office-Backup-WiFi',
    'Backup@8899',
    'WPA',
    'Dual',
    '办公区备用路由器',
    '主 AP 故障或维护时临时切换'
  ).lastInsertRowid;

  const insertDevice = db.prepare(`
    INSERT INTO devices (
      device_code, phone_number, rack_name, shelf_slot, row_index, col_index,
      wifi_id, model, status, notes
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Mirrors the exact 5x9 physical rack layout from the photo:
  // Row 1: cols 1..7 and col 9 (col 8 empty)
  // Row 2: cols 1..6 (cols 7..9 empty)
  // Row 3: cols 1..9 (full row)
  // Row 4: col 1 and col 6
  // Row 5: empty (ready for expansion)
  const demoDevices: Array<
    [string, string, number, number, number | bigint, string, 'online' | 'offline' | 'maintenance', string]
  > = [
    // Row 1
    ['R1-01', '13800101001', 1, 1, w1, 'iPhone 8 Plus', 'online', ''],
    ['R1-02', '13800101002', 1, 2, w1, 'iPhone 8 Plus', 'online', ''],
    ['R1-03', '13800101003', 1, 3, w1, 'iPhone 8 Plus', 'online', '常亮测试机'],
    ['R1-04', '13800101004', 1, 4, w1, 'iPhone 8 Plus', 'online', ''],
    ['R1-05', '13800101005', 1, 5, w1, 'iPhone 8 Plus', 'online', ''],
    ['R1-06', '13800101006', 1, 6, w1, 'iPhone 8 Plus', 'offline', '锁屏后偶发断 Wi-Fi，扫码重连'],
    ['R1-07', '13800101007', 1, 7, w1, 'iPhone 8 Plus', 'online', ''],
    ['R1-09', '13800101009', 1, 9, w3, 'iPhone 8 Plus', 'online', '备用通道'],
    // Row 2
    ['R2-01', '13800102001', 2, 1, w1, 'iPhone 7 Plus', 'online', ''],
    ['R2-02', '13800102002', 2, 2, w1, 'iPhone 7 Plus', 'offline', '待重新连接 Wi-Fi'],
    ['R2-03', '13800102003', 2, 3, w1, 'iPhone 7 Plus', 'online', ''],
    ['R2-04', '13800102004', 2, 4, w1, 'iPhone 7 Plus', 'online', ''],
    ['R2-05', '13800102005', 2, 5, w1, 'iPhone 7 Plus', 'online', ''],
    ['R2-06', '13800102006', 2, 6, w1, 'iPhone 7 Plus', 'maintenance', '充电线接触不良检修'],
    // Row 3 (Full 9 phones)
    ['R3-01', '13900103001', 3, 1, w2, 'iPhone 8', 'online', ''],
    ['R3-02', '13900103002', 3, 2, w2, 'iPhone 8', 'online', ''],
    ['R3-03', '13900103003', 3, 3, w2, 'iPhone 8', 'online', ''],
    ['R3-04', '13900103004', 3, 4, w2, 'iPhone 8', 'online', ''],
    ['R3-05', '13900103005', 3, 5, w2, 'iPhone 8', 'online', ''],
    ['R3-06', '13900103006', 3, 6, w2, 'iPhone 8', 'offline', '路由器重启后未自动回连'],
    ['R3-07', '13900103007', 3, 7, w2, 'iPhone 8', 'online', ''],
    ['R3-08', '13900103008', 3, 8, w2, 'iPhone 8', 'online', ''],
    ['R3-09', '13900103009', 3, 9, w2, 'iPhone 8', 'online', ''],
    // Row 4
    ['R4-01', '13900104001', 4, 1, w2, 'iPhone SE', 'online', ''],
    ['R4-06', '13900104006', 4, 6, w3, 'iPhone SE', 'online', '独立测试机'],
  ];

  for (const [code, phone, r, c, wifiId, model, status, notes] of demoDevices) {
    insertDevice.run(
      code,
      phone,
      '1号手机架',
      formatSlotLabel(r, c),
      r,
      c,
      wifiId,
      model,
      status,
      notes
    );
  }
}
