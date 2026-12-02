import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Database,
  LogOut,
  PhoneCall,
  RefreshCw,
  Shield,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { api } from '@/lib/api';
import { getRenewalInfo, isRenewalAlert } from '@/lib/renewal';
import type {
  AuthState,
  DashboardStats,
  Device,
  RackConfig,
  UserRole,
  WifiNetwork,
} from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LoginScreen } from '@/components/LoginScreen';
import { DevicesView } from '@/components/DevicesView';
import { WifiManagerView } from '@/components/WifiManagerView';
import { DeviceFormDialog, type PrefillSlot } from '@/components/DeviceFormDialog';
import { RackConfigDialog } from '@/components/RackConfigDialog';
import { WifiFormDialog } from '@/components/WifiFormDialog';
import {
  WifiReconnectDialog,
  type WifiReconnectTarget,
} from '@/components/WifiReconnectDialog';
import {
  ImportExportDialog,
  type ImportExportTab,
} from '@/components/ImportExportDialog';

export function App() {
  const [auth, setAuth] = useState<AuthState>({ authenticated: false, role: null });
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [activeTab, setActiveTab] = useState<'devices' | 'wifi'>('devices');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [allDevices, setAllDevices] = useState<Device[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [racks, setRacks] = useState<RackConfig[]>([]);
  const [wifiList, setWifiList] = useState<WifiNetwork[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [rackFilter, setRackFilter] = useState('all');
  const [wifiFilter, setWifiFilter] = useState('all');
  const [dutyOnly, setDutyOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [damagedOnly, setDamagedOnly] = useState(false);

  // Dialog states
  const [deviceDialogOpen, setDeviceDialogOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [prefillSlot, setPrefillSlot] = useState<PrefillSlot | null>(null);

  const [rackDialogOpen, setRackDialogOpen] = useState(false);
  const [editingRack, setEditingRack] = useState<RackConfig | null>(null);

  const [wifiDialogOpen, setWifiDialogOpen] = useState(false);
  const [editingWifi, setEditingWifi] = useState<WifiNetwork | null>(null);
  const [reconnectTarget, setReconnectTarget] = useState<WifiReconnectTarget | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<ImportExportTab>('spreadsheet');

  const isAdmin = auth.role === 'admin';

  const existingCarriers = useMemo(() => {
    const set = new Set<string>();
    for (const d of allDevices) {
      if (d.carrier && d.carrier.trim()) set.add(d.carrier.trim());
    }
    return Array.from(set).sort();
  }, [allDevices]);

  const renewalStats = useMemo(() => {
    let expired = 0;
    let soon = 0;
    for (const d of allDevices) {
      const info = getRenewalInfo(d.renewal_date);
      if (info.state === 'expired') expired++;
      else if (info.state === 'soon') soon++;
    }
    return { expired, soon, total: expired + soon };
  }, [allDevices]);

  const displayedDevices = useMemo(() => {
    if (!expiringOnly) return devices;
    return devices.filter((d) => isRenewalAlert(d.renewal_date));
  }, [devices, expiringOnly]);

  function toReconnectTarget(item: Device): WifiReconnectTarget {
    return {
      ssid: item.wifi_ssid,
      password: item.wifi_password ?? '',
      securityType: item.wifi_security_type ?? 'WPA',
      band: item.wifi_band,
      location: item.wifi_location,
      notes: item.wifi_notes,
      device: item,
    };
  }

  useEffect(() => {
    api.auth
      .me()
      .then((res) => setAuth(res))
      .catch(() => setAuth({ authenticated: false, role: null }))
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadAll = useCallback(async () => {
    if (!auth.authenticated) return;
    setLoadingData(true);
    try {
      const [statsRes, racksRes, wifiRes, allDevicesRes, filteredDevicesRes] =
        await Promise.all([
          api.stats.get(),
          api.racks.list(),
          api.wifi.list(),
          api.devices.list(),
          api.devices.list({
            q: search,
            rack: rackFilter,
            wifi_id: wifiFilter,
            duty: dutyOnly,
            overdue: overdueOnly,
            damaged: damagedOnly,
          }),
        ]);
      setStats(statsRes);
      setRacks(racksRes.items);
      setWifiList(wifiRes.items);
      setAllDevices(allDevicesRes.items);
      setDevices(filteredDevicesRes.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载数据失败');
    } finally {
      setLoadingData(false);
    }
  }, [auth.authenticated, search, rackFilter, wifiFilter, dutyOnly, overdueOnly, damagedOnly]);

  useEffect(() => {
    if (!auth.authenticated) return;
    const timer = setTimeout(() => {
      void loadAll();
    }, 150);
    return () => clearTimeout(timer);
  }, [auth.authenticated, loadAll]);

  function handleLoginSuccess(role: UserRole) {
    setAuth({ authenticated: true, role });
    if (role !== 'admin') {
      setActiveTab('devices');
    }
  }

  async function handleLogout() {
    await api.auth.logout();
    setAuth({ authenticated: false, role: null });
    setActiveTab('devices');
    toast.info('已退出登录');
  }

  async function handleToggleDuty(deviceId: number, tonightDuty: boolean) {
    try {
      const res = await api.devices.updateDuty(deviceId, tonightDuty);
      if (tonightDuty && (res.item.is_overdue || res.item.is_damaged)) {
        const reasons = [
          res.item.is_damaged ? '损坏/维修' : '',
          res.item.is_overdue ? '欠费' : '',
        ]
          .filter(Boolean)
          .join('、');
        toast.warning(
          `已设为「今晚接听」，但注意 ${res.item.device_code} 当前已标记${reasons}！`
        );
      } else {
        toast.success(
          tonightDuty
            ? `已将 ${res.item.device_code} 标记为「今晚接听」`
            : `已取消 ${res.item.device_code} 的「今晚接听」标记`
        );
      }
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId ? toReconnectTarget(res.item) : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '标记失败');
      return null;
    }
  }

  async function handleToggleOverdue(deviceId: number, isOverdue: boolean) {
    try {
      const res = await api.devices.updateOverdue(deviceId, isOverdue);
      toast.success(
        isOverdue
          ? `已将 ${res.item.device_code} 标记为「欠费」`
          : `已取消 ${res.item.device_code} 的欠费标记`
      );
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId ? toReconnectTarget(res.item) : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新欠费状态失败');
      return null;
    }
  }

  async function handleToggleDamaged(deviceId: number, isDamaged: boolean) {
    try {
      const res = await api.devices.updateDamaged(deviceId, isDamaged);
      toast.success(
        isDamaged
          ? `已将 ${res.item.device_code} 标记为「损坏 / 维修」`
          : `已取消 ${res.item.device_code} 的维修标记`
      );
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId ? toReconnectTarget(res.item) : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新维修状态失败');
      return null;
    }
  }

  async function handleClearAllDuty() {
    try {
      const res = await api.devices.clearAllDuty();
      setDutyOnly(false);
      toast.success(`已清空 ${res.clearedCount} 台设备的「今晚接听」标记`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清空失败');
    }
  }

  async function handleUpdateNotes(deviceId: number, notes: string) {
    try {
      const res = await api.devices.updateNotes(deviceId, notes);
      toast.success('设备备注已保存');
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId ? toReconnectTarget(res.item) : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存备注失败');
      return null;
    }
  }

  async function handleChangeDeviceWifi(deviceId: number, wifiId: number | null) {
    try {
      const res = await api.devices.updateWifi(deviceId, wifiId);
      toast.success(
        res.item.wifi_ssid
          ? `已切换设备 Wi-Fi 为「${res.item.wifi_ssid}」`
          : '已取消该设备的 Wi-Fi 绑定'
      );
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId ? toReconnectTarget(res.item) : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换 Wi-Fi 失败');
      return null;
    }
  }

  async function handleDeleteDevice(device: Device) {
    try {
      await api.devices.remove(device.id);
      toast.success(`已删除设备 ${device.device_code}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function handleMoveDevice(
    deviceId: number,
    targetRack: string,
    targetRow: number,
    targetCol: number
  ) {
    try {
      const res = await api.devices.movePosition(deviceId, {
        rack_name: targetRack,
        row_index: targetRow,
        col_index: targetCol,
      });
      if (res.swapped && res.swappedWithCode) {
        toast.success(`已将 ${res.movedCode} 与 ${res.swappedWithCode} 互换位置`);
      } else {
        toast.success(`已将 ${res.movedCode} 移动到 ${res.targetRack} · ${res.targetSlot}`);
      }
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移动位置失败');
    }
  }

  async function handleToggleWifiAvailability(wifi: WifiNetwork, isAvailable: boolean) {
    try {
      await api.wifi.updateAvailability(wifi.id, isAvailable);
      toast.success(
        isAvailable
          ? `已将 Wi-Fi「${wifi.ssid}」恢复为可用`
          : `已将 Wi-Fi「${wifi.ssid}」设为不可用`
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新 Wi-Fi 状态失败');
    }
  }

  async function handleDeleteWifi(wifi: WifiNetwork) {
    try {
      await api.wifi.remove(wifi.id);
      toast.success(`已删除 Wi-Fi「${wifi.ssid}」`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        正在加载 Phone Hub...
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <>
        <Toaster richColors position="top-right" />
        <LoginScreen onSuccess={handleLoginSuccess} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Toaster richColors position="top-right" />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-13 sm:h-14 max-w-[1400px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold leading-none truncate">Phone Hub</h1>
              <p className="text-[11px] text-muted-foreground mt-0.5 hidden sm:block">
                机架手机与 Wi-Fi 管理
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Badge variant={isAdmin ? 'default' : 'secondary'} className="gap-1 text-[11px] px-2">
              <Shield className="h-3 w-3" />
              <span className="hidden sm:inline">{isAdmin ? '管理员模式' : '普通用户'}</span>
              <span className="sm:hidden">{isAdmin ? '管理员' : '普通'}</span>
            </Badge>
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  setImportExportTab('backup');
                  setImportExportOpen(true);
                }}
                title="数据库备份与恢复"
              >
                <Database className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">备份</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => void loadAll()}
              title="刷新数据"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="outline" size="sm" className="h-8 px-2.5 sm:px-3" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">切换 / 退出</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-3 py-4 sm:px-6 sm:py-6 space-y-4 sm:space-y-6">
        {/* KPI Cards: 3 compact columns on mobile too so rack stays above the fold */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <Card>
            <CardContent className="p-2.5 sm:p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                  在位手机
                </p>
                <p className="text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 leading-tight">
                  {stats?.total_devices ?? 0}
                  <span className="text-[11px] sm:text-sm font-normal text-muted-foreground ml-0.5 sm:ml-1">
                    /{stats?.total_slots ?? 0}
                  </span>
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-0.5 truncate hidden sm:block">
                  共 {stats?.total_racks ?? 0} 个物理机架
                </p>
              </div>
              <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                <Smartphone className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-colors ${
              dutyOnly
                ? 'border-violet-500 ring-1 ring-violet-300 bg-violet-50/50'
                : (stats?.tonight_duty_devices ?? 0) > 0
                  ? 'border-violet-200 hover:border-violet-400 bg-violet-50/30'
                  : 'hover:border-violet-300'
            }`}
            onClick={() => {
              setActiveTab('devices');
              setDutyOnly((v) => !v);
            }}
          >
            <CardContent className="p-2.5 sm:p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-violet-700 font-medium truncate">
                  今晚接听
                </p>
                <p className="text-lg sm:text-2xl font-bold text-violet-700 mt-0.5 sm:mt-1 leading-tight">
                  {stats?.tonight_duty_devices ?? 0}
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-0.5 truncate hidden sm:block">
                  点击筛选今晚要接电话的手机
                </p>
              </div>
              <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                <PhoneCall className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={
              isAdmin ? 'cursor-pointer hover:border-primary/40 transition-colors' : undefined
            }
            onClick={() => isAdmin && setActiveTab('wifi')}
          >
            <CardContent className="p-2.5 sm:p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                  已登记 Wi-Fi
                </p>
                <p className="text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1 leading-tight">
                  {stats?.total_wifi ?? 0}
                </p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground mt-0.5 truncate hidden sm:block">
                  {isAdmin ? '点击管理密码与二维码' : '点击手机查看连接信息'}
                </p>
              </div>
              <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                <Wifi className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Expiring / Expired Renewal Alert Banner (auto-shown only when needed) */}
        {renewalStats.total > 0 && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${
              renewalStats.expired > 0
                ? 'border-rose-200 bg-rose-50/70 text-rose-800'
                : 'border-amber-200 bg-amber-50/70 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 shrink-0" />
              <span>
                <strong className="font-semibold">套餐到期提醒：</strong>
                {renewalStats.expired > 0 && (
                  <span>
                    <strong className="text-rose-700">{renewalStats.expired} 台已过期</strong>
                    {renewalStats.soon > 0 ? '，' : ''}
                  </span>
                )}
                {renewalStats.soon > 0 && (
                  <span>
                    <strong>{renewalStats.soon} 台</strong> 7 天内即将到期
                  </span>
                )}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant={expiringOnly ? 'default' : 'outline'}
              className={
                expiringOnly
                  ? 'h-7 bg-amber-600 hover:bg-amber-700 text-white text-xs'
                  : 'h-7 bg-white/80 text-xs'
              }
              onClick={() => {
                setActiveTab('devices');
                setExpiringOnly((v) => !v);
              }}
            >
              {expiringOnly ? '显示全部设备' : '在机架上高亮查看'}
            </Button>
          </div>
        )}

        {/* Main Workspace Tabs */}
        <Tabs
          value={isAdmin ? activeTab : 'devices'}
          onValueChange={(v) => isAdmin && setActiveTab(v as 'devices' | 'wifi')}
        >
          {isAdmin && (
            <TabsList>
              <TabsTrigger value="devices">
                <Smartphone className="h-4 w-4" />
                机架手机看板 ({stats?.total_devices ?? 0})
              </TabsTrigger>
              <TabsTrigger value="wifi">
                <Wifi className="h-4 w-4" />
                Wi-Fi 密码库 ({stats?.total_wifi ?? 0})
              </TabsTrigger>
            </TabsList>
          )}

          <TabsContent value="devices" className={isAdmin ? undefined : 'mt-0'}>
            <DevicesView
              allDevices={allDevices}
              devices={displayedDevices}
              racks={racks}
              wifiList={wifiList}
              isAdmin={isAdmin}
              search={search}
              rackFilter={rackFilter}
              wifiFilter={wifiFilter}
              dutyOnly={dutyOnly}
              overdueOnly={overdueOnly}
              expiringOnly={expiringOnly}
              damagedOnly={damagedOnly}
              tonightDutyCount={stats?.tonight_duty_devices ?? 0}
              overdueCount={stats?.overdue_devices ?? 0}
              expiringCount={renewalStats.total}
              damagedCount={stats?.damaged_devices ?? 0}
              onSearchChange={setSearch}
              onRackFilterChange={setRackFilter}
              onWifiFilterChange={setWifiFilter}
              onDutyOnlyChange={setDutyOnly}
              onOverdueOnlyChange={setOverdueOnly}
              onExpiringOnlyChange={setExpiringOnly}
              onDamagedOnlyChange={setDamagedOnly}
              onClearAllDuty={handleClearAllDuty}
              onToggleDuty={async (id, duty) => {
                await handleToggleDuty(id, duty);
              }}
              onToggleOverdue={async (id, overdue) => {
                await handleToggleOverdue(id, overdue);
              }}
              onToggleDamaged={async (id, damaged) => {
                await handleToggleDamaged(id, damaged);
              }}
              onAddDevice={() => {
                setEditingDevice(null);
                setPrefillSlot(null);
                setDeviceDialogOpen(true);
              }}
              onAddAtSlot={(rackName, row, col) => {
                setEditingDevice(null);
                setPrefillSlot({ rackName, row, col });
                setDeviceDialogOpen(true);
              }}
              onMoveDevice={handleMoveDevice}
              onAddRack={() => {
                setEditingRack(null);
                setRackDialogOpen(true);
              }}
              onEditRack={(rack) => {
                setEditingRack(rack);
                setRackDialogOpen(true);
              }}
              onEditDevice={(device) => {
                setEditingDevice(device);
                setPrefillSlot(null);
                setDeviceDialogOpen(true);
              }}
              onDeleteDevice={handleDeleteDevice}
              onOpenWifiReconnect={setReconnectTarget}
              onOpenImportExport={() => {
                setImportExportTab('spreadsheet');
                setImportExportOpen(true);
              }}
            />
          </TabsContent>

          {isAdmin && (
            <TabsContent value="wifi">
              <WifiManagerView
                wifiList={wifiList}
                isAdmin={isAdmin}
                onAddWifi={() => {
                  setEditingWifi(null);
                  setWifiDialogOpen(true);
                }}
                onEditWifi={(wifi) => {
                  setEditingWifi(wifi);
                  setWifiDialogOpen(true);
                }}
                onToggleAvailability={handleToggleWifiAvailability}
                onDeleteWifi={handleDeleteWifi}
                onOpenQr={setReconnectTarget}
                onSelectWifiDevices={(wifiId) => {
                  setWifiFilter(String(wifiId));
                  setActiveTab('devices');
                }}
              />
            </TabsContent>
          )}
        </Tabs>
      </main>

      {/* Modals */}
      <DeviceFormDialog
        open={deviceDialogOpen}
        editing={editingDevice}
        prefillSlot={prefillSlot}
        wifiList={wifiList}
        racks={racks}
        existingCarriers={existingCarriers}
        onClose={() => setDeviceDialogOpen(false)}
        onSaved={loadAll}
        onDelete={handleDeleteDevice}
      />

      <RackConfigDialog
        open={rackDialogOpen}
        editing={editingRack}
        onClose={() => setRackDialogOpen(false)}
        onSaved={loadAll}
      />

      <WifiFormDialog
        open={wifiDialogOpen}
        editing={editingWifi}
        onClose={() => setWifiDialogOpen(false)}
        onSaved={loadAll}
      />

      <WifiReconnectDialog
        target={reconnectTarget}
        wifiList={wifiList}
        racks={racks}
        isAdmin={isAdmin}
        onClose={() => setReconnectTarget(null)}
        onToggleDuty={handleToggleDuty}
        onToggleOverdue={handleToggleOverdue}
        onToggleDamaged={handleToggleDamaged}
        onUpdateNotes={handleUpdateNotes}
        onChangeWifi={handleChangeDeviceWifi}
        onMoveDevice={async (deviceId, targetRack, targetRow, targetCol) => {
          await handleMoveDevice(deviceId, targetRack, targetRow, targetCol);
          setReconnectTarget(null);
        }}
        onEditDevice={(device) => {
          setEditingDevice(device);
          setPrefillSlot(null);
          setDeviceDialogOpen(true);
        }}
        onDeleteDevice={handleDeleteDevice}
      />

      <ImportExportDialog
        open={importExportOpen}
        initialTab={importExportTab}
        isAdmin={isAdmin}
        onClose={() => setImportExportOpen(false)}
        onImported={loadAll}
      />
    </div>
  );
}
export default App;
