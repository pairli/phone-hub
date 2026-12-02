import { Hono } from 'hono';
import {
  ensureRackExists,
  formatSlotLabel,
  getDb,
  parseSlotCoords,
} from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import {
  buildCsv,
  buildTemplateRows,
  buildXlsx,
  parseUploadFile,
  type ExportDeviceRow,
} from '../utils/spreadsheet.js';

export const deviceRoutes = new Hono();

deviceRoutes.use('*', requireAuth);

const SELECT_DEVICE_SQL = `
  SELECT
    d.id,
    d.device_code,
    d.phone_number,
    d.lock_passcode,
    d.carrier,
    d.plan_info,
    d.balance,
    d.renewal_date,
    d.rack_name,
    d.shelf_slot,
    d.row_index,
    d.col_index,
    d.wifi_id,
    d.model,
    d.status,
    d.tonight_duty,
    d.is_overdue,
    d.is_damaged,
    d.notes,
    d.created_at,
    d.updated_at,
    w.ssid AS wifi_ssid,
    w.password AS wifi_password,
    w.security_type AS wifi_security_type,
    w.band AS wifi_band,
    w.location AS wifi_location,
    w.notes AS wifi_notes,
    w.is_available AS wifi_is_available
  FROM devices d
  LEFT JOIN wifi_networks w ON d.wifi_id = w.id
`;

function normalizeCoords(body: {
  row_index?: number | null;
  col_index?: number | null;
  shelf_slot?: string;
}) {
  let rowIndex =
    body.row_index !== undefined && body.row_index !== null && Number(body.row_index) >= 1
      ? Number(body.row_index)
      : null;
  let colIndex =
    body.col_index !== undefined && body.col_index !== null && Number(body.col_index) >= 1
      ? Number(body.col_index)
      : null;

  const rawSlot = (body.shelf_slot ?? '').trim();
  if ((rowIndex === null || colIndex === null) && rawSlot) {
    const parsed = parseSlotCoords(rawSlot);
    rowIndex = rowIndex ?? parsed.row_index;
    colIndex = colIndex ?? parsed.col_index;
  }

  const shelfSlot = formatSlotLabel(rowIndex, colIndex, rawSlot);
  return { rowIndex, colIndex, shelfSlot };
}

deviceRoutes.get('/', (c) => {
  const db = getDb();
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  const rack = (c.req.query('rack') ?? '').trim();
  const wifiId = (c.req.query('wifi_id') ?? '').trim();
  const status = (c.req.query('status') ?? '').trim();
  const duty = (c.req.query('duty') ?? '').trim();
  const overdue = (c.req.query('overdue') ?? '').trim();
  const damaged = (c.req.query('damaged') ?? '').trim();

  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (q) {
    clauses.push(`(
      LOWER(d.device_code) LIKE ? OR
      LOWER(d.phone_number) LIKE ? OR
      LOWER(d.carrier) LIKE ? OR
      LOWER(d.plan_info) LIKE ? OR
      LOWER(d.renewal_date) LIKE ? OR
      LOWER(d.rack_name) LIKE ? OR
      LOWER(d.shelf_slot) LIKE ? OR
      LOWER(d.model) LIKE ? OR
      LOWER(d.notes) LIKE ? OR
      LOWER(COALESCE(w.ssid, '')) LIKE ?
    )`);
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like, like, like, like);
  }

  if (rack && rack !== 'all') {
    clauses.push('d.rack_name = ?');
    params.push(rack);
  }

  if (wifiId && wifiId !== 'all') {
    if (wifiId === 'none') {
      clauses.push('d.wifi_id IS NULL');
    } else if (Number.isInteger(Number(wifiId))) {
      clauses.push('d.wifi_id = ?');
      params.push(Number(wifiId));
    }
  }

  if (status && status !== 'all') {
    clauses.push('d.status = ?');
    params.push(status);
  }

  if (duty === '1' || duty === 'true') {
    clauses.push('d.tonight_duty = 1');
  }

  if (overdue === '1' || overdue === 'true') {
    clauses.push('d.is_overdue = 1');
  }

  if (damaged === '1' || damaged === 'true') {
    clauses.push('d.is_damaged = 1');
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const items = db
    .prepare(
      `${SELECT_DEVICE_SQL} ${whereSql}
       ORDER BY d.rack_name COLLATE NOCASE ASC,
                COALESCE(d.row_index, 999) ASC,
                COALESCE(d.col_index, 999) ASC,
                d.device_code COLLATE NOCASE ASC`
    )
    .all(...params);

  const racks = (
    db
      .prepare('SELECT name FROM racks ORDER BY id ASC')
      .all() as { name: string }[]
  ).map((r) => r.name);

  return c.json({ items, racks });
});

deviceRoutes.get('/export', async (c) => {
  const format = (c.req.query('format') ?? 'csv').toLowerCase();
  const template = c.req.query('template') === '1';

  let rows: ExportDeviceRow[];
  if (template) {
    rows = buildTemplateRows();
  } else {
    const db = getDb();
    const raw = db
      .prepare(
        `${SELECT_DEVICE_SQL}
         ORDER BY d.rack_name COLLATE NOCASE ASC,
                  COALESCE(d.row_index, 999) ASC,
                  COALESCE(d.col_index, 999) ASC,
                  d.device_code COLLATE NOCASE ASC`
      )
      .all() as Record<string, unknown>[];

    rows = raw.map((r) => ({
      device_code: String(r.device_code ?? ''),
      phone_number: String(r.phone_number ?? ''),
      lock_passcode: String(r.lock_passcode ?? ''),
      carrier: String(r.carrier ?? ''),
      plan_info: String(r.plan_info ?? ''),
      balance: String(r.balance ?? ''),
      renewal_date: String(r.renewal_date ?? ''),
      rack_name: String(r.rack_name ?? ''),
      shelf_slot: String(r.shelf_slot ?? ''),
      wifi_ssid: String(r.wifi_ssid ?? ''),
      wifi_password: String(r.wifi_password ?? ''),
      wifi_security_type: String(r.wifi_security_type ?? 'WPA'),
      model: String(r.model ?? ''),
      status: String(r.status ?? 'online'),
      tonight_duty: Boolean(r.tonight_duty),
      is_overdue: Boolean(r.is_overdue),
      is_damaged: Boolean(r.is_damaged),
      notes: String(r.notes ?? ''),
    }));
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  const baseName = template ? 'phone-hub-template' : `phone-hub-devices-${dateTag}`;

  if (format === 'xlsx') {
    const buf = await buildXlsx(rows);
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }

  const csv = buildCsv(rows);
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${baseName}.csv"`,
    },
  });
});

deviceRoutes.post('/import', requireAdmin, async (c) => {
  const dryRun = c.req.query('dryRun') === '1';
  const formData = await c.req.formData();
  const file = formData.get('file');

  if (!file || typeof file === 'string') {
    return c.json({ error: '请上传 .csv 或 .xlsx 文件' }, 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = await parseUploadFile(file.name, buffer);

  if (parsed.length === 0) {
    return c.json({ error: '未解析到有效数据行，请检查表头是否包含「设备编号」' }, 400);
  }

  const validRows = parsed.filter((r) => !r.error);
  const invalidRows = parsed.filter((r) => Boolean(r.error));

  if (dryRun) {
    return c.json({
      dryRun: true,
      total: parsed.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      rows: parsed.slice(0, 100),
    });
  }

  const db = getDb();
  let createdCount = 0;
  let updatedCount = 0;
  let wifiCreatedCount = 0;

  const findWifiBySsid = db.prepare('SELECT id, password FROM wifi_networks WHERE ssid = ?');
  const insertWifi = db.prepare(`
    INSERT INTO wifi_networks (ssid, password, security_type, band, location, notes)
    VALUES (?, ?, ?, 'Dual', '', '批量导入自动创建')
  `);
  const updateWifiPwd = db.prepare(`
    UPDATE wifi_networks SET password = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `);
  const findDeviceByCode = db.prepare('SELECT id FROM devices WHERE device_code = ?');
  const insertDevice = db.prepare(`
    INSERT INTO devices (
      device_code, phone_number, lock_passcode, carrier, plan_info, balance, renewal_date,
      rack_name, shelf_slot, row_index, col_index, wifi_id, model, status, notes
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateDevice = db.prepare(`
    UPDATE devices
    SET phone_number = ?, lock_passcode = ?, carrier = ?, plan_info = ?, balance = ?, renewal_date = ?,
        rack_name = ?, shelf_slot = ?, row_index = ?, col_index = ?,
        wifi_id = ?, model = ?, status = ?, notes = ?,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);

  db.exec('BEGIN');
  try {
    for (const row of validRows) {
      const rackName = row.rack_name || '1号手机架';
      ensureRackExists(db, rackName);

      const { row_index, col_index } = parseSlotCoords(row.shelf_slot);
      const slotLabel = formatSlotLabel(row_index, col_index, row.shelf_slot);

      let wifiId: number | null = null;
      if (row.wifi_ssid) {
        const existingWifi = findWifiBySsid.get(row.wifi_ssid) as
          | { id: number; password: string }
          | undefined;

        if (existingWifi) {
          wifiId = existingWifi.id;
          if (row.wifi_password && !existingWifi.password) {
            updateWifiPwd.run(row.wifi_password, existingWifi.id);
          }
        } else {
          const securityType = row.wifi_password ? 'WPA' : 'nopass';
          const res = insertWifi.run(row.wifi_ssid, row.wifi_password, securityType);
          wifiId = Number(res.lastInsertRowid);
          wifiCreatedCount++;
        }
      }

      const existingDevice = findDeviceByCode.get(row.device_code) as
        | { id: number }
        | undefined;

      if (existingDevice) {
        updateDevice.run(
          row.phone_number,
          row.lock_passcode,
          row.carrier,
          row.plan_info,
          row.balance,
          row.renewal_date,
          rackName,
          slotLabel,
          row_index,
          col_index,
          wifiId,
          row.model,
          row.status,
          row.notes,
          existingDevice.id
        );
        updatedCount++;
      } else {
        insertDevice.run(
          row.device_code,
          row.phone_number,
          row.lock_passcode,
          row.carrier,
          row.plan_info,
          row.balance,
          row.renewal_date,
          rackName,
          slotLabel,
          row_index,
          col_index,
          wifiId,
          row.model,
          row.status,
          row.notes
        );
        createdCount++;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return c.json({
    dryRun: false,
    createdCount,
    updatedCount,
    wifiCreatedCount,
    skippedCount: invalidRows.length,
  });
});

deviceRoutes.post('/', requireAdmin, async (c) => {
  const body = await c.req.json<{
    device_code?: string;
    phone_number?: string;
    lock_passcode?: string;
    carrier?: string;
    plan_info?: string;
    balance?: string;
    renewal_date?: string;
    rack_name?: string;
    shelf_slot?: string;
    row_index?: number | null;
    col_index?: number | null;
    wifi_id?: number | null;
    model?: string;
    status?: string;
    notes?: string;
  }>();

  const deviceCode = (body.device_code ?? '').trim();
  if (!deviceCode) {
    return c.json({ error: '设备编号不能为空' }, 400);
  }

  const phoneNumber = (body.phone_number ?? '').trim();
  const lockPasscode = (body.lock_passcode ?? '').trim();
  const carrier = (body.carrier ?? '').trim();
  const planInfo = (body.plan_info ?? '').trim();
  const balance = (body.balance ?? '').trim();
  const renewalDate = (body.renewal_date ?? '').trim();
  const rackName = (body.rack_name ?? '').trim() || '1号手机架';
  const { rowIndex, colIndex, shelfSlot } = normalizeCoords(body);
  const wifiId =
    body.wifi_id === null || body.wifi_id === undefined || body.wifi_id === 0
      ? null
      : Number(body.wifi_id);
  const model = (body.model ?? '').trim();
  const status =
    body.status === 'offline' || body.status === 'maintenance' ? body.status : 'online';
  const notes = (body.notes ?? '').trim();

  const db = getDb();
  ensureRackExists(db, rackName);

  if (wifiId !== null) {
    const wifiRow = db
      .prepare('SELECT id, ssid, is_available FROM wifi_networks WHERE id = ?')
      .get(wifiId) as { id: number; ssid: string; is_available: number } | undefined;
    if (!wifiRow) {
      return c.json({ error: '所选 Wi-Fi 不存在' }, 400);
    }
    if (!wifiRow.is_available) {
      return c.json({ error: `Wi-Fi「${wifiRow.ssid}」当前不可用，无法选择` }, 400);
    }
  }

  // Check slot occupancy conflict if coordinates provided
  if (rowIndex !== null && colIndex !== null) {
    const occupied = db
      .prepare(
        'SELECT device_code FROM devices WHERE rack_name = ? AND row_index = ? AND col_index = ?'
      )
      .get(rackName, rowIndex, colIndex) as { device_code: string } | undefined;
    if (occupied) {
      return c.json(
        {
          error: `${rackName} 的 ${rowIndex}排-${colIndex}列 已被设备「${occupied.device_code}」占用`,
        },
        409
      );
    }
  }

  try {
    const result = db
      .prepare(
        `
        INSERT INTO devices (
          device_code, phone_number, lock_passcode, carrier, plan_info, balance, renewal_date,
          rack_name, shelf_slot, row_index, col_index, wifi_id, model, status, notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        deviceCode,
        phoneNumber,
        lockPasscode,
        carrier,
        planInfo,
        balance,
        renewalDate,
        rackName,
        shelfSlot,
        rowIndex,
        colIndex,
        wifiId,
        model,
        status,
        notes
      );

    const created = db
      .prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`)
      .get(result.lastInsertRowid);
    return c.json({ item: created }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      return c.json({ error: `设备编号 "${deviceCode}" 已存在` }, 409);
    }
    if (message.includes('FOREIGN KEY')) {
      return c.json({ error: '所选 Wi-Fi 不存在' }, 400);
    }
    throw err;
  }
});

deviceRoutes.put('/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{
    device_code?: string;
    phone_number?: string;
    lock_passcode?: string;
    carrier?: string;
    plan_info?: string;
    balance?: string;
    renewal_date?: string;
    rack_name?: string;
    shelf_slot?: string;
    row_index?: number | null;
    col_index?: number | null;
    wifi_id?: number | null;
    model?: string;
    status?: string;
    notes?: string;
  }>();

  const deviceCode = (body.device_code ?? '').trim();
  if (!deviceCode) {
    return c.json({ error: '设备编号不能为空' }, 400);
  }

  const phoneNumber = (body.phone_number ?? '').trim();
  const lockPasscode = (body.lock_passcode ?? '').trim();
  const carrier = (body.carrier ?? '').trim();
  const planInfo = (body.plan_info ?? '').trim();
  const balance = (body.balance ?? '').trim();
  const renewalDate = (body.renewal_date ?? '').trim();
  const rackName = (body.rack_name ?? '').trim() || '1号手机架';
  const { rowIndex, colIndex, shelfSlot } = normalizeCoords(body);
  const wifiId =
    body.wifi_id === null || body.wifi_id === undefined || body.wifi_id === 0
      ? null
      : Number(body.wifi_id);
  const model = (body.model ?? '').trim();
  const status =
    body.status === 'offline' || body.status === 'maintenance' ? body.status : 'online';
  const notes = (body.notes ?? '').trim();

  const db = getDb();
  ensureRackExists(db, rackName);

  const currentDevice = db
    .prepare('SELECT wifi_id FROM devices WHERE id = ?')
    .get(id) as { wifi_id: number | null } | undefined;
  if (!currentDevice) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  if (wifiId !== null && wifiId !== currentDevice.wifi_id) {
    const wifiRow = db
      .prepare('SELECT id, ssid, is_available FROM wifi_networks WHERE id = ?')
      .get(wifiId) as { id: number; ssid: string; is_available: number } | undefined;
    if (!wifiRow) {
      return c.json({ error: '所选 Wi-Fi 不存在' }, 400);
    }
    if (!wifiRow.is_available) {
      return c.json({ error: `Wi-Fi「${wifiRow.ssid}」当前不可用，无法选择` }, 400);
    }
  }

  if (rowIndex !== null && colIndex !== null) {
    const occupied = db
      .prepare(
        'SELECT device_code FROM devices WHERE rack_name = ? AND row_index = ? AND col_index = ? AND id != ?'
      )
      .get(rackName, rowIndex, colIndex, id) as { device_code: string } | undefined;
    if (occupied) {
      return c.json(
        {
          error: `${rackName} 的 ${rowIndex}排-${colIndex}列 已被设备「${occupied.device_code}」占用`,
        },
        409
      );
    }
  }

  try {
    const result = db
      .prepare(
        `
        UPDATE devices
        SET device_code = ?, phone_number = ?, lock_passcode = ?, carrier = ?, plan_info = ?, balance = ?, renewal_date = ?,
            rack_name = ?, shelf_slot = ?, row_index = ?, col_index = ?, wifi_id = ?, model = ?, status = ?, notes = ?,
            updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `
      )
      .run(
        deviceCode,
        phoneNumber,
        lockPasscode,
        carrier,
        planInfo,
        balance,
        renewalDate,
        rackName,
        shelfSlot,
        rowIndex,
        colIndex,
        wifiId,
        model,
        status,
        notes,
        id
      );

    if (result.changes === 0) {
      return c.json({ error: '未找到该设备' }, 404);
    }

    const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
    return c.json({ item: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE')) {
      return c.json({ error: `设备编号 "${deviceCode}" 已存在` }, 409);
    }
    throw err;
  }
});

deviceRoutes.patch('/:id/status', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ status?: string }>();
  if (
    body.status !== 'online' &&
    body.status !== 'offline' &&
    body.status !== 'maintenance'
  ) {
    return c.json({ error: '无效的状态值' }, 400);
  }

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(body.status, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.post('/duty/clear', (c) => {
  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET tonight_duty = 0, updated_at = datetime('now', 'localtime') WHERE tonight_duty = 1`
    )
    .run();
  return c.json({ ok: true, clearedCount: Number(result.changes) });
});

deviceRoutes.patch('/:id/duty', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ tonight_duty?: boolean | number }>();
  const dutyVal = body.tonight_duty ? 1 : 0;

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET tonight_duty = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(dutyVal, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.patch('/:id/overdue', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ is_overdue?: boolean | number }>();
  const overdueVal = body.is_overdue ? 1 : 0;

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET is_overdue = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(overdueVal, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.patch('/:id/damaged', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ is_damaged?: boolean | number }>();
  const damagedVal = body.is_damaged ? 1 : 0;

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET is_damaged = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(damagedVal, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.patch('/:id/notes', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ notes?: string }>();
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  const db = getDb();
  const result = db
    .prepare(
      `UPDATE devices SET notes = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(notes, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.patch('/:id/wifi', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{ wifi_id?: number | null }>();
  const wifiId =
    body.wifi_id === null || body.wifi_id === undefined || body.wifi_id === 0
      ? null
      : Number(body.wifi_id);

  if (wifiId !== null && !Number.isInteger(wifiId)) {
    return c.json({ error: '无效的 Wi-Fi ID' }, 400);
  }

  const db = getDb();
  if (wifiId !== null) {
    const wifiRow = db
      .prepare('SELECT id, ssid, is_available FROM wifi_networks WHERE id = ?')
      .get(wifiId) as { id: number; ssid: string; is_available: number } | undefined;
    if (!wifiRow) {
      return c.json({ error: '所选 Wi-Fi 不存在' }, 400);
    }
    if (!wifiRow.is_available) {
      return c.json({ error: `Wi-Fi「${wifiRow.ssid}」当前不可用，无法选择` }, 400);
    }
  }

  const result = db
    .prepare(
      `UPDATE devices SET wifi_id = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    )
    .run(wifiId, id);

  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  const updated = db.prepare(`${SELECT_DEVICE_SQL} WHERE d.id = ?`).get(id);
  return c.json({ item: updated });
});

deviceRoutes.patch('/:id/position', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const body = await c.req.json<{
    rack_name?: string;
    row_index?: number | null;
    col_index?: number | null;
  }>();

  const targetRack = (body.rack_name ?? '').trim();
  const targetRow = Number(body.row_index);
  const targetCol = Number(body.col_index);

  if (
    !targetRack ||
    !Number.isInteger(targetRow) ||
    targetRow < 1 ||
    !Number.isInteger(targetCol) ||
    targetCol < 1
  ) {
    return c.json({ error: '请提供有效的目标机架和排/列坐标' }, 400);
  }

  const db = getDb();
  const source = db
    .prepare(
      'SELECT id, device_code, rack_name, row_index, col_index FROM devices WHERE id = ?'
    )
    .get(id) as
    | {
        id: number;
        device_code: string;
        rack_name: string;
        row_index: number | null;
        col_index: number | null;
      }
    | undefined;

  if (!source) {
    return c.json({ error: '未找到该设备' }, 404);
  }

  ensureRackExists(db, targetRack);

  if (
    source.rack_name === targetRack &&
    source.row_index === targetRow &&
    source.col_index === targetCol
  ) {
    return c.json({
      ok: true,
      swapped: false,
      movedCode: source.device_code,
    });
  }

  const occupant = db
    .prepare(
      'SELECT id, device_code FROM devices WHERE rack_name = ? AND row_index = ? AND col_index = ? AND id != ?'
    )
    .get(targetRack, targetRow, targetCol, id) as
    | { id: number; device_code: string }
    | undefined;

  const targetSlotLabel = formatSlotLabel(targetRow, targetCol);
  const sourceSlotLabel = formatSlotLabel(source.row_index, source.col_index);

  const updatePos = db.prepare(`
    UPDATE devices
    SET rack_name = ?, row_index = ?, col_index = ?, shelf_slot = ?,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);

  db.exec('BEGIN');
  try {
    if (occupant) {
      updatePos.run(
        source.rack_name,
        source.row_index,
        source.col_index,
        sourceSlotLabel,
        occupant.id
      );
    }
    updatePos.run(targetRack, targetRow, targetCol, targetSlotLabel, source.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return c.json({
    ok: true,
    swapped: Boolean(occupant),
    movedCode: source.device_code,
    swappedWithCode: occupant?.device_code ?? null,
    targetRack,
    targetSlot: targetSlotLabel,
  });
});

deviceRoutes.delete('/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: '无效的设备 ID' }, 400);

  const db = getDb();
  const result = db.prepare('DELETE FROM devices WHERE id = ?').run(id);
  if (result.changes === 0) {
    return c.json({ error: '未找到该设备' }, 404);
  }
  return c.json({ ok: true });
});
