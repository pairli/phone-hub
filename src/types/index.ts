export type UserRole = 'viewer' | 'admin';

export type DeviceStatus = 'online' | 'offline' | 'maintenance';
export type WifiSecurityType = 'WPA' | 'WEP' | 'nopass';
export type WifiBand = '2.4G' | '5G' | 'Dual';

export interface AuthState {
  authenticated: boolean;
  role: UserRole | null;
}

export interface RackConfig {
  id: number;
  name: string;
  rows: number;
  cols: number;
  notes: string;
  device_count: number;
  offline_count: number;
  created_at: string;
  updated_at: string;
}

export interface WifiNetwork {
  id: number;
  ssid: string;
  password: string;
  security_type: WifiSecurityType;
  band: WifiBand;
  location: string;
  notes: string;
  is_available: number | boolean;
  device_count: number;
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: number;
  device_code: string;
  phone_number: string;
  lock_passcode: string;
  carrier: string;
  plan_info: string;
  balance: string;
  renewal_date: string;
  rack_name: string;
  shelf_slot: string;
  row_index: number | null;
  col_index: number | null;
  wifi_id: number | null;
  model: string;
  status: DeviceStatus;
  tonight_duty: number | boolean;
  is_overdue: number | boolean;
  is_damaged: number | boolean;
  notes: string;
  created_at: string;
  updated_at: string;
  wifi_ssid: string | null;
  wifi_password: string | null;
  wifi_security_type: WifiSecurityType | null;
  wifi_band: WifiBand | null;
  wifi_location: string | null;
  wifi_notes: string | null;
  wifi_is_available: number | boolean | null;
}

export interface DashboardStats {
  total_devices: number;
  online_devices: number;
  offline_devices: number;
  maintenance_devices: number;
  tonight_duty_devices: number;
  tonight_duty_offline: number;
  overdue_devices: number;
  damaged_devices: number;
  total_racks: number;
  total_slots: number;
  total_wifi: number;
}

export interface ImportPreviewRow {
  rowNumber: number;
  device_code: string;
  phone_number: string;
  lock_passcode: string;
  rack_name: string;
  shelf_slot: string;
  wifi_ssid: string;
  wifi_password: string;
  model: string;
  status: DeviceStatus;
  tonight_duty: number | boolean;
  notes: string;
  error?: string;
}

export interface ImportPreviewResult {
  dryRun: true;
  total: number;
  validCount: number;
  invalidCount: number;
  rows: ImportPreviewRow[];
}

export interface ImportCommitResult {
  dryRun: false;
  createdCount: number;
  updatedCount: number;
  wifiCreatedCount: number;
  skippedCount: number;
}
