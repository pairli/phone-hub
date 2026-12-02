import ExcelJS from 'exceljs';

export interface ExportDeviceRow {
  device_code: string;
  phone_number: string;
  lock_passcode: string;
  carrier: string;
  plan_info: string;
  balance: string;
  renewal_date: string;
  rack_name: string;
  shelf_slot: string;
  wifi_ssid: string;
  wifi_password: string;
  wifi_security_type: string;
  model: string;
  status: string;
  tonight_duty?: boolean;
  is_overdue?: boolean;
  is_damaged?: boolean;
  notes: string;
}

export interface ParsedImportRow {
  rowNumber: number;
  device_code: string;
  phone_number: string;
  lock_passcode: string;
  carrier: string;
  plan_info: string;
  balance: string;
  renewal_date: string;
  rack_name: string;
  shelf_slot: string;
  wifi_ssid: string;
  wifi_password: string;
  model: string;
  status: 'online' | 'offline' | 'maintenance';
  notes: string;
  error?: string;
}

const HEADERS = [
  { key: 'device_code', label: '设备编号', width: 16 },
  { key: 'phone_number', label: '手机号', width: 18 },
  { key: 'lock_passcode', label: '锁屏密码', width: 14 },
  { key: 'carrier', label: '运营商', width: 16 },
  { key: 'plan_info', label: '套餐', width: 20 },
  { key: 'balance', label: '余额', width: 14 },
  { key: 'renewal_date', label: '到期/续费日期', width: 16 },
  { key: 'rack_name', label: '机架分组', width: 16 },
  { key: 'shelf_slot', label: '架位', width: 14 },
  { key: 'wifi_ssid', label: 'Wi-Fi SSID', width: 22 },
  { key: 'wifi_password', label: 'Wi-Fi 密码', width: 20 },
  { key: 'model', label: '机型', width: 18 },
  { key: 'tonight_duty', label: '今晚接听', width: 12 },
  { key: 'is_overdue', label: '是否欠费', width: 12 },
  { key: 'is_damaged', label: '损坏/维修', width: 12 },
  { key: 'notes', label: '备注', width: 28 },
] as const;

const STATUS_TO_LABEL: Record<string, string> = {
  online: '在线',
  offline: '断链/离线',
  maintenance: '维护中',
};

function normalizeStatus(raw: string): 'online' | 'offline' | 'maintenance' {
  const val = raw.trim().toLowerCase();
  if (!val || val === 'online' || val === '在线' || val === '正常') return 'online';
  if (val === 'offline' || val.includes('离线') || val.includes('断链') || val.includes('断网')) {
    return 'offline';
  }
  if (val === 'maintenance' || val.includes('维护') || val.includes('维修')) {
    return 'maintenance';
  }
  return 'online';
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(rows: ExportDeviceRow[]): string {
  const headerLine = HEADERS.map((h) => escapeCsvCell(h.label)).join(',');
  const lines = rows.map((row) =>
    [
      row.device_code,
      row.phone_number,
      row.lock_passcode,
      row.carrier,
      row.plan_info,
      row.balance,
      row.renewal_date,
      row.rack_name,
      row.shelf_slot,
      row.wifi_ssid,
      row.wifi_password,
      row.model,
      row.tonight_duty ? '是' : '否',
      row.is_overdue ? '是' : '否',
      row.is_damaged ? '是' : '否',
      row.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  // UTF-8 BOM so Microsoft Excel displays Chinese characters properly
  return '\uFEFF' + [headerLine, ...lines].join('\r\n');
}

export async function buildXlsx(rows: ExportDeviceRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Phone Hub';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('设备列表', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = HEADERS.map((h) => ({
    header: h.label,
    key: h.key,
    width: h.width,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF18181B' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const row of rows) {
    sheet.addRow({
      device_code: row.device_code,
      phone_number: row.phone_number,
      lock_passcode: row.lock_passcode,
      carrier: row.carrier,
      plan_info: row.plan_info,
      balance: row.balance,
      renewal_date: row.renewal_date,
      rack_name: row.rack_name,
      shelf_slot: row.shelf_slot,
      wifi_ssid: row.wifi_ssid,
      wifi_password: row.wifi_password,
      model: row.model,
      tonight_duty: row.tonight_duty ? '是' : '否',
      is_overdue: row.is_overdue ? '是' : '否',
      is_damaged: row.is_damaged ? '是' : '否',
      notes: row.notes,
    });
  }

  // Format phone numbers, lock passcodes, dates & device codes as text so Excel won't strip leading zeros
  sheet.getColumn('phone_number').numFmt = '@';
  sheet.getColumn('lock_passcode').numFmt = '@';
  sheet.getColumn('balance').numFmt = '@';
  sheet.getColumn('renewal_date').numFmt = '@';
  sheet.getColumn('device_code').numFmt = '@';
  sheet.getColumn('wifi_password').numFmt = '@';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildTemplateRows(): ExportDeviceRow[] {
  return [
    {
      device_code: 'A1-01',
      phone_number: '13800138001',
      lock_passcode: '123456',
      carrier: 'Ultra Mobile',
      plan_info: '$3/月 PayGo',
      balance: '$12.50',
      renewal_date: '2026-12-31',
      rack_name: '1号手机架',
      shelf_slot: '1层-01',
      wifi_ssid: 'Rack-AP-01-5G',
      wifi_password: 'YourWifiPassword',
      wifi_security_type: 'WPA',
      model: 'Redmi Note 13',
      status: 'online',
      notes: '示例数据，可替换为真实设备',
    },
  ];
}

function parseCsvMatrix(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r') {
        if (cleaned[i + 1] === '\n') i++;
        row.push(cell.trim());
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell.trim());
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

const HEADER_ALIASES: Record<string, keyof Omit<ParsedImportRow, 'rowNumber' | 'error'>> = {
  设备编号: 'device_code',
  编号: 'device_code',
  device_code: 'device_code',
  devicecode: 'device_code',
  code: 'device_code',
  手机号: 'phone_number',
  电话: 'phone_number',
  电话号码: 'phone_number',
  phone_number: 'phone_number',
  phone: 'phone_number',
  锁屏密码: 'lock_passcode',
  手机密码: 'lock_passcode',
  解锁密码: 'lock_passcode',
  开机密码: 'lock_passcode',
  lock_passcode: 'lock_passcode',
  passcode: 'lock_passcode',
  运营商: 'carrier',
  卡片运营商: 'carrier',
  sim运营商: 'carrier',
  carrier: 'carrier',
  套餐: 'plan_info',
  资费: 'plan_info',
  套餐信息: 'plan_info',
  plan: 'plan_info',
  plan_info: 'plan_info',
  余额: 'balance',
  话费余额: 'balance',
  卡片余额: 'balance',
  balance: 'balance',
  '到期/续费日期': 'renewal_date',
  到期日期: 'renewal_date',
  续费日期: 'renewal_date',
  到期日: 'renewal_date',
  续费日: 'renewal_date',
  renewal_date: 'renewal_date',
  机架分组: 'rack_name',
  机架: 'rack_name',
  分组: 'rack_name',
  架号: 'rack_name',
  rack_name: 'rack_name',
  rack: 'rack_name',
  架位: 'shelf_slot',
  位置: 'shelf_slot',
  层位: 'shelf_slot',
  shelf_slot: 'shelf_slot',
  slot: 'shelf_slot',
  'wi-fi ssid': 'wifi_ssid',
  'wifi ssid': 'wifi_ssid',
  ssid: 'wifi_ssid',
  wifi: 'wifi_ssid',
  wifi名称: 'wifi_ssid',
  'wi-fi名称': 'wifi_ssid',
  wifi_ssid: 'wifi_ssid',
  'wi-fi 密码': 'wifi_password',
  'wifi 密码': 'wifi_password',
  wifi密码: 'wifi_password',
  'wi-fi密码': 'wifi_password',
  wifi_password: 'wifi_password',
  密码: 'wifi_password',
  机型: 'model',
  型号: 'model',
  设备型号: 'model',
  model: 'model',
  状态: 'status',
  status: 'status',
  备注: 'notes',
  说明: 'notes',
  notes: 'notes',
  note: 'notes',
};

function mapMatrixToRows(matrix: string[][]): ParsedImportRow[] {
  if (matrix.length < 2) return [];
  const rawHeaders = matrix[0];
  const colMap = new Map<number, keyof Omit<ParsedImportRow, 'rowNumber' | 'error'>>();

  rawHeaders.forEach((h, idx) => {
    const normalized = h.trim().toLowerCase();
    const mapped = HEADER_ALIASES[h.trim()] ?? HEADER_ALIASES[normalized];
    if (mapped) colMap.set(idx, mapped);
  });

  const results: ParsedImportRow[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    if (!cells || cells.every((c) => !c || !c.trim())) continue;

    const item: ParsedImportRow = {
      rowNumber: r + 1,
      device_code: '',
      phone_number: '',
      lock_passcode: '',
      carrier: '',
      plan_info: '',
      balance: '',
      renewal_date: '',
      rack_name: '默认机架',
      shelf_slot: '',
      wifi_ssid: '',
      wifi_password: '',
      model: '',
      status: 'online',
      notes: '',
    };

    colMap.forEach((field, idx) => {
      const value = (cells[idx] ?? '').trim();
      if (field === 'status') {
        item.status = normalizeStatus(value);
      } else if (field === 'rack_name') {
        item.rack_name = value || '默认机架';
      } else {
        item[field] = value;
      }
    });

    if (!item.device_code) {
      item.error = '缺少必填项「设备编号」';
    }

    results.push(item);
  }

  return results;
}

export async function parseUploadFile(
  filename: string,
  buffer: Buffer
): Promise<ParsedImportRow[]> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const matrix: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const text =
          cell.text !== undefined && cell.text !== null
            ? String(cell.text)
            : cell.value !== null && cell.value !== undefined
              ? String(cell.value)
              : '';
        values[colNumber - 1] = text.trim();
      });
      matrix.push(values);
    });
    return mapMatrixToRows(matrix);
  }

  const text = buffer.toString('utf-8');
  return mapMatrixToRows(parseCsvMatrix(text));
}
