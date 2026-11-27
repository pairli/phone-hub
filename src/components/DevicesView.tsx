import { useMemo, useState } from 'react';
import {
  Copy,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  Search,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Device, DeviceStatus, RackConfig, WifiNetwork } from '@/types';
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
  statusFilter: string;
  onSearchChange: (val: string) => void;
  onRackFilterChange: (val: string) => void;
  onWifiFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onAddDevice: () => void;
  onAddAtSlot: (rackName: string, row: number, col: number) => void;
  onAddRack: () => void;
  onEditRack: (rack: RackConfig) => void;
  onEditDevice: (device: Device) => void;
  onDeleteDevice: (device: Device) => Promise<void>;
  onChangeStatus: (deviceId: number, status: DeviceStatus) => Promise<void>;
  onOpenWifiReconnect: (target: WifiReconnectTarget) => void;
  onOpenImportExport: () => void;
}

const STATUS_META: Record<
  DeviceStatus,
  { label: string; variant: 'success' | 'danger' | 'warning'; dot: string }
> = {
  online: { label: '在线正常', variant: 'success', dot: 'bg-emerald-500' },
  offline: { label: '断链 / 离线', variant: 'danger', dot: 'bg-rose-500' },
  maintenance: { label: '维护中', variant: 'warning', dot: 'bg-amber-500' },
};

export function DevicesView({
  allDevices,
  devices,
  racks,
  wifiList,
  isAdmin,
  search,
  rackFilter,
  wifiFilter,
  statusFilter,
  onSearchChange,
  onRackFilterChange,
  onWifiFilterChange,
  onStatusFilterChange,
  onAddDevice,
  onAddAtSlot,
  onAddRack,
  onEditRack,
  onEditDevice,
  onDeleteDevice,
  onChangeStatus,
  onOpenWifiReconnect,
  onOpenImportExport,
}: DevicesViewProps) {
  // Default to 1:1 physical rack visual view!
  const [viewMode, setViewMode] = useState<'rack' | 'table'>('rack');
  const [deletingDevice, setDeletingDevice] = useState<Device | null>(null);

  const matchedDeviceIds = useMemo(
    () => new Set(devices.map((d) => d.id)),
    [devices]
  );

  async function handleCopyPhone(phone: string) {
    if (!phone) return;
    const ok = await copyText(phone);
    if (ok) toast.success(`已复制手机号：${phone}`);
  }

  function triggerReconnect(device: Device) {
    onOpenWifiReconnect({
      ssid: device.wifi_ssid,
      password: device.wifi_password ?? '',
      securityType: device.wifi_security_type ?? 'WPA',
      band: device.wifi_band,
      location: device.wifi_location,
      device,
    });
  }

  const hasFilters =
    Boolean(search) || rackFilter !== 'all' || wifiFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Filter & action toolbar */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="搜索编号 / 手机号 / Wi-Fi / 备注..."
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="pl-8"
                />
              </div>

              <Select value={rackFilter} onValueChange={onRackFilterChange}>
                <SelectTrigger className="w-[136px]">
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
                <SelectTrigger className="w-[158px]">
                  <SelectValue placeholder="全部 Wi-Fi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部 Wi-Fi</SelectItem>
                  <SelectItem value="none">未绑定 Wi-Fi</SelectItem>
                  {wifiList.map((w) => (
                    <SelectItem key={w.id} value={String(w.id)}>
                      {w.ssid}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={onStatusFilterChange}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="online">在线正常</SelectItem>
                  <SelectItem value="offline">断链 / 离线</SelectItem>
                  <SelectItem value="maintenance">维护中</SelectItem>
                </SelectContent>
              </Select>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onSearchChange('');
                    onRackFilterChange('all');
                    onWifiFilterChange('all');
                    onStatusFilterChange('all');
                  }}
                >
                  重置筛选
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                <Button
                  variant={viewMode === 'rack' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-7 px-2.5"
                  onClick={() => setViewMode('rack')}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  机架实物视图
                </Button>
                <Button
                  variant={viewMode === 'table' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-7 px-2.5"
                  onClick={() => setViewMode('table')}
                >
                  <List className="h-3.5 w-3.5" />
                  列表
                </Button>
              </div>

              <Button variant="outline" size="sm" onClick={onOpenImportExport}>
                <FileSpreadsheet className="h-4 w-4" />
                {isAdmin ? '导入 / 导出' : '导出表格'}
              </Button>

              {isAdmin && (
                <Button size="sm" onClick={onAddDevice}>
                  <Plus className="h-4 w-4" />
                  新增手机
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {viewMode === 'rack' ? (
        <RackVisualView
          racks={racks}
          allDevices={allDevices}
          matchedDeviceIds={matchedDeviceIds}
          hasActiveFilters={Boolean(search) || wifiFilter !== 'all' || statusFilter !== 'all'}
          rackFilter={rackFilter}
          isAdmin={isAdmin}
          onSelectDevice={triggerReconnect}
          onAddAtSlot={onAddAtSlot}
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
        /* Table view */
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>设备编号</TableHead>
                <TableHead>机架 / 坐标</TableHead>
                <TableHead>手机号</TableHead>
                <TableHead>连接 Wi-Fi（断链重连）</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>机型 / 备注</TableHead>
                {isAdmin && <TableHead className="text-right">操作</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.map((device) => {
                const statusMeta = STATUS_META[device.status];
                return (
                  <TableRow key={device.id}>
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
                      {device.wifi_ssid ? (
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Wifi className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            <span className="font-medium text-sm truncate max-w-[160px]">
                              {device.wifi_ssid}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant={device.status === 'offline' ? 'default' : 'outline'}
                            className="h-7 px-2.5 text-xs shrink-0"
                            onClick={() => triggerReconnect(device)}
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
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" className="cursor-pointer" title="点击切换设备状态">
                            <Badge variant={statusMeta.variant}>
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`}
                              />
                              {statusMeta.label}
                            </Badge>
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem
                            onClick={() => onChangeStatus(device.id, 'online')}
                          >
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            设为在线正常
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onChangeStatus(device.id, 'offline')}
                          >
                            <span className="h-2 w-2 rounded-full bg-rose-500" />
                            标记断链 / 离线
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onChangeStatus(device.id, 'maintenance')}
                          >
                            <span className="h-2 w-2 rounded-full bg-amber-500" />
                            标记维护中
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
      )}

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
