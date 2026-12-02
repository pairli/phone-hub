import type {
  AuthState,
  DashboardStats,
  Device,
  DeviceStatus,
  ImportCommitResult,
  ImportPreviewResult,
  RackConfig,
  WifiBand,
  WifiNetwork,
  WifiSecurityType,
} from '@/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const api = {
  auth: {
    me: () => request<AuthState>('/api/auth/me'),
    login: (passcode: string) =>
      request<AuthState>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  },

  stats: {
    get: () => request<DashboardStats>('/api/stats'),
  },

  racks: {
    list: () => request<{ items: RackConfig[] }>('/api/racks'),
    create: (payload: { name: string; rows: number; cols: number; notes: string }) =>
      request<{ item: RackConfig }>('/api/racks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: { name: string; rows: number; cols: number; notes: string }
    ) =>
      request<{ item: RackConfig }>(`/api/racks/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    remove: (id: number) =>
      request<{ ok: boolean }>(`/api/racks/${id}`, { method: 'DELETE' }),
  },

  wifi: {
    list: () => request<{ items: WifiNetwork[] }>('/api/wifi'),
    create: (payload: {
      ssid: string;
      password: string;
      security_type: WifiSecurityType;
      band: WifiBand;
      location: string;
      notes: string;
      is_available?: boolean;
    }) =>
      request<{ item: WifiNetwork }>('/api/wifi', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: {
        ssid: string;
        password: string;
        security_type: WifiSecurityType;
        band: WifiBand;
        location: string;
        notes: string;
        is_available?: boolean;
      }
    ) =>
      request<{ item: WifiNetwork }>(`/api/wifi/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    updateAvailability: (id: number, is_available: boolean) =>
      request<{ item: WifiNetwork }>(`/api/wifi/${id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available }),
      }),
    remove: (id: number) =>
      request<{ ok: boolean }>(`/api/wifi/${id}`, { method: 'DELETE' }),
  },

  devices: {
    list: (params?: {
      q?: string;
      rack?: string;
      wifi_id?: string;
      status?: string;
      duty?: boolean;
      overdue?: boolean;
      damaged?: boolean;
    }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.rack && params.rack !== 'all') qs.set('rack', params.rack);
      if (params?.wifi_id && params.wifi_id !== 'all') qs.set('wifi_id', params.wifi_id);
      if (params?.status && params.status !== 'all') qs.set('status', params.status);
      if (params?.duty) qs.set('duty', '1');
      if (params?.overdue) qs.set('overdue', '1');
      if (params?.damaged) qs.set('damaged', '1');
      const query = qs.toString();
      return request<{ items: Device[]; racks: string[] }>(
        `/api/devices${query ? `?${query}` : ''}`
      );
    },
    create: (payload: {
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
      notes: string;
    }) =>
      request<{ item: Device }>('/api/devices', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: {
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
        notes: string;
      }
    ) =>
      request<{ item: Device }>(`/api/devices/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    updateStatus: (id: number, status: DeviceStatus) =>
      request<{ item: Device }>(`/api/devices/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    updateDuty: (id: number, tonight_duty: boolean) =>
      request<{ item: Device }>(`/api/devices/${id}/duty`, {
        method: 'PATCH',
        body: JSON.stringify({ tonight_duty }),
      }),
    updateOverdue: (id: number, is_overdue: boolean) =>
      request<{ item: Device }>(`/api/devices/${id}/overdue`, {
        method: 'PATCH',
        body: JSON.stringify({ is_overdue }),
      }),
    updateDamaged: (id: number, is_damaged: boolean) =>
      request<{ item: Device }>(`/api/devices/${id}/damaged`, {
        method: 'PATCH',
        body: JSON.stringify({ is_damaged }),
      }),
    updateNotes: (id: number, notes: string) =>
      request<{ item: Device }>(`/api/devices/${id}/notes`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      }),
    clearAllDuty: () =>
      request<{ ok: boolean; clearedCount: number }>('/api/devices/duty/clear', {
        method: 'POST',
      }),
    updateWifi: (id: number, wifi_id: number | null) =>
      request<{ item: Device }>(`/api/devices/${id}/wifi`, {
        method: 'PATCH',
        body: JSON.stringify({ wifi_id }),
      }),
    movePosition: (
      id: number,
      payload: { rack_name: string; row_index: number; col_index: number }
    ) =>
      request<{
        ok: boolean;
        swapped: boolean;
        movedCode: string;
        swappedWithCode: string | null;
        targetRack: string;
        targetSlot: string;
      }>(`/api/devices/${id}/position`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    remove: (id: number) =>
      request<{ ok: boolean }>(`/api/devices/${id}`, { method: 'DELETE' }),
    previewImport: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return request<ImportPreviewResult>('/api/devices/import?dryRun=1', {
        method: 'POST',
        body: form,
      });
    },
    commitImport: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return request<ImportCommitResult>('/api/devices/import', {
        method: 'POST',
        body: form,
      });
    },
    exportUrl: (format: 'csv' | 'xlsx', template = false) =>
      `/api/devices/export?format=${format}${template ? '&template=1' : ''}`,
  },

  backup: {
    downloadUrl: () => '/api/backup/download',
    restore: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return request<{
        ok: boolean;
        devicesCount: number;
        wifiCount: number;
        racksCount: number;
        safetyBackup: string;
      }>('/api/backup/restore', {
        method: 'POST',
        body: form,
      });
    },
  },
};
