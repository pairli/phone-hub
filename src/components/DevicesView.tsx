import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Copy,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  PhoneCall,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Device, RackConfig, WifiNetwork } from '@/types';
import { getRenewalInfo } from '@/lib/renewal';
import { copyText } from '@/lib/utils';
import type { WifiReconnectTarget } from './WifiReconnectDialog';
import { RackVisualView } from './RackVisualView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface DevicesViewProps {
  allDevices: Device[];
  devices: Device[];
  racks: RackConfig[];
  wifiList: WifiNetwork[];
  isAdmin: boolean;
  search: string;
  rackFilter: string;
  wifiFilter: string;
  dutyOnly: boolean;
  overdueOnly: boolean;
  expiringOnly: boolean;
  damagedOnly: boolean;
  tonightDutyCount: number;
  overdueCount: number;
  expiringCount: number;
  damagedCount: number;
  onSearchChange: (val: string) => void;
  onRackFilterChange: (val: string) => void;
  onWifiFilterChange: (val: string) => void;
  onDutyOnlyChange: (val: boolean) => void;
  onOverdueOnlyChange: (val: boolean) => void;
  onExpiringOnlyChange: (val: boolean) => void;
  onDamagedOnlyChange: (val: boolean) => void;
  onClearAllDuty: () => Promise<void>;
  onToggleDuty: (deviceId: number, tonightDuty: boolean) => Promise<void>;
  onToggleOverdue: (deviceId: number, isOverdue: boolean) => Promise<void>;
  onToggleDamaged: (deviceId: number, isDamaged: boolean) => Promise<void>;
  onAddDevice: () => void;
  onAddAtSlot: (rackName: string, row: number, col: number) => void;
  onMoveDevice: (
    deviceId: number,
    targetRack: string,
    targetRow: number,
    targetCol: number
  ) => Promise<void>;
  onAddRack: () => void;
  onEditRack: (rack: RackConfig) => void;
  onEditDevice: (device: Device) => void;
  onDeleteDevice: (device: Device) => Promise<void>;
  onOpenWifiReconnect: (target: WifiReconnectTarget) => void;
  onOpenImportExport: () => void;
}

export function DevicesView({
  allDevices,
  devices,
  racks,
  wifiList,
  isAdmin,
  search,
  rackFilter,
  wifiFilter,
  dutyOnly,
  overdueOnly,
  expiringOnly,
  damagedOnly,
  tonightDutyCount,
  overdueCount,
  expiringCount,
  damagedCount,
  onSearchChange,
  onRackFilterChange,
  onWifiFilterChange,
  onDutyOnlyChange,
  onOverdueOnlyChange,
  onExpiringOnlyChange,
  onDamagedOnlyChange,
  onClearAllDuty,
  onToggleDuty,
  onToggleOverdue,
  onToggleDamaged,
  onAddDevice,
  onAddAtSlot,
  onMoveDevice,
  onAddRack,
  onEditRack,
  onEditDevice,
  onDeleteDevice,
  onOpenWifiReconnect,
  onOpenImportExport,
}: DevicesViewProps) {
  // Default to 1:1 physical rack visual view!
  const [viewMode, setViewMode] = useState<'rack' | 'table'>('rack');
  const [deletingDevice, setDeletingDevice] = useState<Device | null>(null);
  const [confirmClearDuty, setConfirmClearDuty] = useState(false);

  const matchedDeviceIds = useMemo(
    () => new Set(devices.map((d) => d.id)),
    [devices]
  );

  async function handleCopyPhone(phone: string) {
    if (!phone) return;
    const ok = await copyText(phone);
    if (ok) toast.success(`已复制手机号：${phone}`);
  }

  function triggerReconnect(device: Device, initialTab?: 'info' | 'wifi' | 'notes') {
    onOpenWifiReconnect({
      ssid: device.wifi_ssid,
      password: device.wifi_password ?? '',
      securityType: device.wifi_security_type ?? 'WPA',
      band: device.wifi_band,
      location: device.wifi_location,
      notes: device.wifi_notes,
      device,
      initialTab,
    });
  }

  const hasFilters =
    Boolean(search) ||
    rackFilter !== 'all' ||
    wifiFilter !== 'all' ||
    dutyOnly ||
    overdueOnly ||
    expiringOnly ||
    damagedOnly;

  return (
    <div className="space-y-4">
      {/* Filter & action toolbar */}
      <Card>
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="搜索编号 / 手机号 / 运营商 / Wi-Fi / 备注..."
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="pl-8"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <Select value={rackFilter} onValueChange={onRackFilterChange}>
                  <SelectTrigger className="w-full sm:w-[136px]">
                    <SelectValue placeholder="全部机架" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部机架</SelectItem>
                    {racks.map((r) => (
                      <SelectItem key={r.id} value={r.name}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={wifiFilter} onValueChange={onWifiFilterChange}>
                  <SelectTrigger className="w-full sm:w-[158px]">
                    <SelectValue placeholder="全部 Wi-Fi" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部 Wi-Fi</SelectItem>
                    <SelectItem value="none">未绑定 Wi-Fi</SelectItem>
                    {wifiList.map((w) => (
                      <SelectItem key={w.id} value={String(w.id)}>
                        {w.ssid}
                        {!w.is_available ? ' (不可用)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={dutyOnly ? 'default' : 'outline'}
                  onClick={() => onDutyOnlyChange(!dutyOnly)}
                  className={
                    dutyOnly
                      ? 'bg-violet-600 hover:bg-violet-700 text-white'
                      : 'border-violet-200 text-violet-700 hover:bg-violet-50'
                  }
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  今晚接听 ({tonightDutyCount})
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant={overdueOnly ? 'destructive' : 'outline'}
                  onClick={() => onOverdueOnlyChange(!overdueOnly)}
                  className={
                    overdueOnly
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700'
                  }
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                  欠费 ({overdueCount})
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant={expiringOnly ? 'default' : 'outline'}
                  onClick={() => onExpiringOnlyChange(!expiringOnly)}
                  className={
                    expiringOnly
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'border-amber-300 text-amber-700 hover:bg-amber-50'
                  }
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  到期提醒 ({expiringCount})
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant={damagedOnly ? 'default' : 'outline'}
                  onClick={() => onDamagedOnlyChange(!damagedOnly)}
                  className={
                    damagedOnly
                      ? 'bg-zinc-700 hover:bg-zinc-800 text-white'
                      : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }
                >
                  <Wrench className="h-3.5 w-3.5" />
                  损坏/维修 ({damagedCount})
                </Button>

                {tonightDutyCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-xs text-muted-foreground hover:text-violet-700"
                    onClick={() => setConfirmClearDuty(true)}
                    title="清空所有设备的「今晚接听」标记"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    清空今晚标记
                  </Button>
                )}

                {hasFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      onSearchChange('');
                      onRackFilterChange('all');
                      onWifiFilterChange('all');
                      onDutyOnlyChange(false);
                      onOverdueOnlyChange(false);
                      onExpiringOnlyChange(false);
                      onDamagedOnlyChange(false);
                    }}
                  >
                    重置筛选
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t lg:border-t-0 lg:pt-0">
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                <Button
                  variant={viewMode === 'rack' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setViewMode('rack')}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  机架视图
                </Button>
                <Button
                  variant={viewMode === 'table' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setViewMode('table')}
                >
                  <List className="h-3.5 w-3.5" />
                  列表
                </Button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onOpenImportExport}>
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>{isAdmin ? '导入 / 导出' : '导出'}</span>
                </Button>

                {isAdmin && (
                  <Button size="sm" className="h-8 text-xs" onClick={onAddDevice}>
                    <Plus className="h-3.5 w-3.5" />
                    新增手机
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {viewMode === 'rack' ? (
        <RackVisualView
          racks={racks}
          allDevices={allDevices}
          matchedDeviceIds={matchedDeviceIds}
          hasActiveFilters={
            Boolean(search) ||
            wifiFilter !== 'all' ||
            dutyOnly ||
            overdueOnly ||
            expiringOnly ||
            damagedOnly
          }
          rackFilter={rackFilter}
          isAdmin={isAdmin}
          onSelectDevice={triggerReconnect}
          onAddAtSlot={onAddAtSlot}
          onMoveDevice={onMoveDevice}
          onAddRack={onAddRack}
          onEditRack={onEditRack}
        />
      ) : devices.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Smartphone className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="text-sm font-medium">暂无匹配的手机设备</p>
            <p className="text-xs text-muted-foreground mt-1">
              {hasFilters
                ? '尝试清空搜索条件或切换筛选器'
                : isAdmin
                  ? '点击右上角「新增手机」或使用「导入 / 导出」批量录入'
                  : '请联系管理员录入机架设备信息'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile responsive card list (< md) */}
          <div className="space-y-2.5 md:hidden">
            {devices.map((device) => {
              const renewal = getRenewalInfo(device.renewal_date);
              return (
                <Card
                  key={device.id}
                  className={
                    device.is_damaged
                      ? 'border-dashed border-zinc-400 bg-zinc-100/60'
                      : device.is_overdue || renewal.state === 'expired'
                        ? 'border-rose-400 bg-rose-50/25'
                        : renewal.state === 'soon'
                          ? 'border-amber-400 bg-amber-50/25'
                          : device.tonight_duty
                            ? 'border-violet-400 bg-violet-50/25'
                            : undefined
                  }
                >
                  <CardContent className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-sm">
                            {device.device_code}
                          </span>
                          <Badge variant="secondary" className="font-mono text-[11px]">
                            {device.rack_name}
                            {device.shelf_slot ? ` · ${device.shelf_slot}` : ''}
                          </Badge>
                          {Boolean(device.is_damaged) && (
                            <Badge variant="secondary" className="gap-1 text-[11px] bg-zinc-200 text-zinc-800">
                              <Wrench className="h-3 w-3" />
                              损坏/维修
                            </Badge>
                          )}
                          {Boolean(device.is_overdue) && (
                            <Badge variant="danger" className="gap-1 text-[11px]">
                              <AlertCircle className="h-3 w-3" />
                              欠费
                            </Badge>
                          )}
                          {renewal.state === 'expired' && (
                            <Badge variant="danger" className="gap-1 text-[11px]">
                              <CalendarClock className="h-3 w-3" />
                              {renewal.label}
                            </Badge>
                          )}
                          {renewal.state === 'soon' && (
                            <Badge variant="warning" className="gap-1 text-[11px]">
                              <CalendarClock className="h-3 w-3" />
                              {renewal.label}
                            </Badge>
                          )}
                        </div>
                        {device.phone_number && (
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(device.phone_number)}
                            className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <span>{device.phone_number}</span>
                            <Copy className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void onToggleDuty(device.id, !Boolean(device.tonight_duty))
                        }
                        className="cursor-pointer shrink-0"
                      >
                        {device.tonight_duty ? (
                          <Badge variant="duty" className="gap-1">
                            <PhoneCall className="h-3 w-3" />
                            今晚接听
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-muted-foreground">
                            <PhoneCall className="h-3 w-3" />
                            设为接听
                          </Badge>
                        )}
                      </button>
                    </div>

                    {(device.carrier ||
                      device.plan_info ||
                      device.balance ||
                      device.renewal_date) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        {device.carrier && (
                          <Badge variant="outline" className="font-normal">
                            {device.carrier}
                          </Badge>
                        )}
                        {device.plan_info && <span>{device.plan_info}</span>}
                        {device.balance && (
                          <span className="font-mono text-foreground font-medium">
                            余额 {device.balance}
                          </span>
                        )}
                        {device.renewal_date && (
                          <span
                            className={`font-mono ${
                              renewal.state === 'expired'
                                ? 'text-rose-600 font-semibold'
                                : renewal.state === 'soon'
                                  ? 'text-amber-700 font-semibold'
                                  : ''
                            }`}
                          >
                            到期 {device.renewal_date}
                          </span>
                        )}
                      </div>
                    )}

                    {(device.model || device.notes) && (
                      <p className="text-xs text-muted-foreground truncate">
                        {[device.model, device.notes].filter(Boolean).join(' · ')}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t">
                      <div className="flex items-center gap-1.5 min-w-0 text-xs">
                        {device.wifi_ssid ? (
                          <>
                            {device.wifi_is_available === 0 ? (
                              <WifiOff className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <Wifi className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            )}
                            <span
                              className={`font-medium truncate ${
                                device.wifi_is_available === 0 ? 'text-rose-600' : ''
                              }`}
                            >
                              {device.wifi_ssid}
                            </span>
                            {device.wifi_is_available === 0 && (
                              <Badge variant="danger" className="h-4 px-1 text-[10px] shrink-0">
                                不可用
                              </Badge>
                            )}
                          </>
                        ) : (
                          <>
                            <WifiOff className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            <span className="text-muted-foreground">未绑定 Wi-Fi</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => triggerReconnect(device)}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          详情 / 扫码
                        </Button>
                        {isAdmin && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => onEditDevice(device)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Desktop Table view (>= md) */}
          <Card className="hidden md:block overflow-hidden">
            <Table>
            <TableHeader>
              <TableRow>
                <TableHead>设备编号</TableHead>
                <TableHead>机架 / 坐标</TableHead>
                <TableHead>手机号</TableHead>
                <TableHead>运营商 / 套餐</TableHead>
                <TableHead>连接 Wi-Fi</TableHead>
                <TableHead>标记</TableHead>
                <TableHead>机型 / 备注</TableHead>
                {isAdmin && <TableHead className="text-right">操作</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.map((device) => {
                const renewal = getRenewalInfo(device.renewal_date);
                return (
                  <TableRow
                    key={device.id}
                    className={
                      device.is_damaged
                        ? 'bg-zinc-100/70'
                        : device.is_overdue || renewal.state === 'expired'
                          ? 'bg-rose-50/35'
                          : renewal.state === 'soon'
                            ? 'bg-amber-50/35'
                            : undefined
                    }
                  >
                    <TableCell>
                      <span className="font-mono font-semibold text-sm">
                        {device.device_code}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{device.rack_name}</span>
                        {device.shelf_slot && (
                          <span className="font-mono text-xs text-muted-foreground">
                            {device.shelf_slot}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {device.phone_number ? (
                        <button
                          type="button"
                          onClick={() => handleCopyPhone(device.phone_number)}
                          className="group inline-flex items-center gap-1.5 font-mono text-sm hover:text-primary cursor-pointer"
                          title="点击复制手机号"
                        >
                          <span>{device.phone_number}</span>
                          <Copy className="h-3.5 w-3.5 opacity-0 group-hover:opacity-70 transition-opacity" />
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">未填</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {device.carrier ||
                      device.plan_info ||
                      device.balance ||
                      device.renewal_date ? (
                        <div className="max-w-[200px] space-y-0.5">
                          {(device.carrier || device.balance) && (
                            <div className="flex items-center gap-1.5 text-xs">
                              {device.carrier && (
                                <span className="font-medium truncate">
                                  {device.carrier}
                                </span>
                              )}
                              {device.balance && (
                                <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 shrink-0">
                                  {device.balance}
                                </span>
                              )}
                            </div>
                          )}
                          {device.plan_info && (
                            <div
                              className="text-xs text-muted-foreground truncate"
                              title={device.plan_info}
                            >
                              {device.plan_info}
                            </div>
                          )}
                          {device.renewal_date && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`font-mono text-[11px] ${
                                  renewal.state === 'expired'
                                    ? 'text-rose-600 font-semibold'
                                    : renewal.state === 'soon'
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-muted-foreground'
                                }`}
                              >
                                {device.renewal_date}
                              </span>
                              {renewal.state === 'expired' && (
                                <Badge variant="danger" className="h-4 px-1.5 text-[10px]">
                                  {renewal.label}
                                </Badge>
                              )}
                              {renewal.state === 'soon' && (
                                <Badge variant="warning" className="h-4 px-1.5 text-[10px]">
                                  {renewal.label}
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {device.wifi_ssid ? (
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {device.wifi_is_available === 0 ? (
                              <WifiOff className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <Wifi className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            )}
                            <span
                              className={`font-medium text-sm truncate max-w-[140px] ${
                                device.wifi_is_available === 0 ? 'text-rose-600' : ''
                              }`}
                            >
                              {device.wifi_ssid}
                            </span>
                            {device.wifi_is_available === 0 && (
                              <Badge variant="danger" className="h-4 px-1 text-[10px] shrink-0">
                                不可用
                              </Badge>
                            )}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs shrink-0"
                            onClick={() => triggerReconnect(device, 'wifi')}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            密码 / 扫码
                          </Button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <WifiOff className="h-3.5 w-3.5" />
                          未绑定
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleDuty(device.id, !Boolean(device.tonight_duty))
                          }
                          className="cursor-pointer"
                          title={
                            device.tonight_duty
                              ? '点击取消「今晚接听」'
                              : '点击标记为「今晚接听」'
                          }
                        >
                          {device.tonight_duty ? (
                            <Badge variant="duty" className="gap-1">
                              <PhoneCall className="h-3 w-3" />
                              今晚接听
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 text-muted-foreground hover:border-violet-300 hover:text-violet-700"
                            >
                              <PhoneCall className="h-3 w-3" />
                              设为接听
                            </Badge>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void onToggleDamaged(device.id, !Boolean(device.is_damaged))
                          }
                          className="cursor-pointer"
                          title={
                            device.is_damaged ? '点击取消损坏/维修标记' : '点击标记损坏/维修'
                          }
                        >
                          {device.is_damaged ? (
                            <Badge
                              variant="secondary"
                              className="gap-1 bg-zinc-700 text-white"
                            >
                              <Wrench className="h-3 w-3" />
                              损坏/维修
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 text-muted-foreground hover:border-zinc-400 hover:text-zinc-800"
                            >
                              <Wrench className="h-3 w-3" />
                              标维修
                            </Badge>
                          )}
                        </button>

                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onToggleOverdue(device.id, !Boolean(device.is_overdue))
                            }
                            className="cursor-pointer"
                            title={device.is_overdue ? '点击取消欠费标记' : '点击标记欠费'}
                          >
                            {device.is_overdue ? (
                              <Badge variant="danger" className="gap-1">
                                <AlertCircle className="h-3 w-3" />
                                欠费
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="gap-1 text-muted-foreground hover:border-rose-300 hover:text-rose-600"
                              >
                                <AlertCircle className="h-3 w-3" />
                                标欠费
                              </Badge>
                            )}
                          </button>
                        ) : (
                          Boolean(device.is_overdue) && (
                            <Badge variant="danger" className="gap-1">
                              <AlertCircle className="h-3 w-3" />
                              欠费
                            </Badge>
                          )
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="max-w-[200px]">
                        {device.model && (
                          <div className="text-xs font-medium truncate">{device.model}</div>
                        )}
                        {device.notes && (
                          <div
                            className="text-xs text-muted-foreground truncate"
                            title={device.notes}
                          >
                            {device.notes}
                          </div>
                        )}
                        {!device.model && !device.notes && (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onEditDevice(device)}>
                              <Pencil className="h-4 w-4" />
                              编辑设备
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeletingDevice(device)}
                            >
                              <Trash2 className="h-4 w-4" />
                              删除设备
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
            </Table>
          </Card>
        </>
      )}

      {/* Clear Tonight Duty confirmation */}
      <AlertDialog open={confirmClearDuty} onOpenChange={setConfirmClearDuty}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空所有「今晚接听」标记？</AlertDialogTitle>
            <AlertDialogDescription>
              将清空当前 {tonightDutyCount} 台设备的「今晚接听」标记，方便重新挑选。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-violet-600 hover:bg-violet-700 text-white"
              onClick={async () => {
                await onClearAllDuty();
                setConfirmClearDuty(false);
              }}
            >
              确认清空
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={Boolean(deletingDevice)}
        onOpenChange={(open) => !open && setDeletingDevice(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除设备？</AlertDialogTitle>
            <AlertDialogDescription>
              将永久删除设备「{deletingDevice?.device_code}」（手机号：
              {deletingDevice?.phone_number || '未填'}），此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (deletingDevice) {
                  await onDeleteDevice(deletingDevice);
                  setDeletingDevice(null);
                }
              }}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
