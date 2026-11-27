import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { api } from '@/lib/api';
import type {
  AuthState,
  DashboardStats,
  Device,
  DeviceStatus,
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
import { ImportExportDialog } from '@/components/ImportExportDialog';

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
  const [statusFilter, setStatusFilter] = useState('all');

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

  const isAdmin = auth.role === 'admin';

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
            status: statusFilter,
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
  }, [auth.authenticated, search, rackFilter, wifiFilter, statusFilter]);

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

  async function handleChangeStatus(deviceId: number, status: DeviceStatus) {
    try {
      const res = await api.devices.updateStatus(deviceId, status);
      toast.success('设备状态已更新');
      setReconnectTarget((prev) =>
        prev?.device?.id === deviceId
          ? {
              ssid: res.item.wifi_ssid,
              password: res.item.wifi_password ?? '',
              securityType: res.item.wifi_security_type ?? 'WPA',
              band: res.item.wifi_band,
              location: res.item.wifi_location,
              device: res.item,
            }
          : prev
      );
      await loadAll();
      return res.item;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '状态更新失败');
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
        prev?.device?.id === deviceId
          ? {
              ssid: res.item.wifi_ssid,
              password: res.item.wifi_password ?? '',
              securityType: res.item.wifi_security_type ?? 'WPA',
              band: res.item.wifi_band,
              location: res.item.wifi_location,
              device: res.item,
            }
          : prev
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
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-none">Phone Hub</h1>
              <p className="text-[11px] text-muted-foreground mt-0.5 hidden sm:block">
                机架手机 & Wi-Fi 断链重连管理
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={isAdmin ? 'default' : 'secondary'} className="gap-1">
              <Shield className="h-3 w-3" />
              {isAdmin ? '管理员模式' : '普通用户'}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void loadAll()}
              title="刷新数据"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">切换 / 退出</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">机架在位手机</p>
                <p className="text-2xl font-bold mt-1">
                  {stats?.total_devices ?? 0}
                  <span className="text-sm font-normal text-muted-foreground ml-1">
                    / {stats?.total_slots ?? 0} 槽位
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  共 {stats?.total_racks ?? 0} 个物理机架
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                <Smartphone className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:border-emerald-300 transition-colors"
            onClick={() => {
              setActiveTab('devices');
              setStatusFilter(statusFilter === 'online' ? 'all' : 'online');
            }}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">在线正常</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  {stats?.online_devices ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  点击在机架上高亮在线机器
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={`cursor-pointer transition-colors ${
              (stats?.offline_devices ?? 0) > 0
                ? 'border-rose-200 hover:border-rose-400 bg-rose-50/30'
                : 'hover:border-muted-foreground/40'
            }`}
            onClick={() => {
              setActiveTab('devices');
              setStatusFilter(statusFilter === 'offline' ? 'all' : 'offline');
            }}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">断链 / 离线待重连</p>
                <p className="text-2xl font-bold text-rose-600 mt-1">
                  {stats?.offline_devices ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  点击在机架上高亮定位
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card
            className={
              isAdmin ? 'cursor-pointer hover:border-primary/40 transition-colors' : undefined
            }
            onClick={() => isAdmin && setActiveTab('wifi')}
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">已登记 Wi-Fi</p>
                <p className="text-2xl font-bold mt-1">{stats?.total_wifi ?? 0}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {isAdmin ? '点击管理密码与二维码' : '点选手机查看对应密码'}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                <Wifi className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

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
              devices={devices}
              racks={racks}
              wifiList={wifiList}
              isAdmin={isAdmin}
              search={search}
              rackFilter={rackFilter}
              wifiFilter={wifiFilter}
              statusFilter={statusFilter}
              onSearchChange={setSearch}
              onRackFilterChange={setRackFilter}
              onWifiFilterChange={setWifiFilter}
              onStatusFilterChange={setStatusFilter}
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
              onChangeStatus={async (id, status) => {
                await handleChangeStatus(id, status);
              }}
              onOpenWifiReconnect={setReconnectTarget}
              onOpenImportExport={() => setImportExportOpen(true)}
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
        onClose={() => setDeviceDialogOpen(false)}
        onSaved={loadAll}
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
        isAdmin={isAdmin}
        onClose={() => setReconnectTarget(null)}
        onChangeStatus={handleChangeStatus}
        onChangeWifi={handleChangeDeviceWifi}
        onEditDevice={(device) => {
          setEditingDevice(device);
          setPrefillSlot(null);
          setDeviceDialogOpen(true);
        }}
      />

      <ImportExportDialog
        open={importExportOpen}
        isAdmin={isAdmin}
        onClose={() => setImportExportOpen(false)}
        onImported={loadAll}
      />
    </div>
  );
}
export default App;
