import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  MapPin,
  Pencil,
  QrCode,
  Smartphone,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Device, DeviceStatus, WifiNetwork, WifiSecurityType } from '@/types';
import { generateWifiQrDataUrl } from '@/lib/wifi-qr';
import { copyText } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

export interface WifiReconnectTarget {
  ssid: string | null;
  password: string;
  securityType: WifiSecurityType;
  band?: string | null;
  location?: string | null;
  device?: Device;
}

interface WifiReconnectDialogProps {
  target: WifiReconnectTarget | null;
  wifiList: WifiNetwork[];
  isAdmin: boolean;
  onClose: () => void;
  onChangeStatus?: (deviceId: number, status: DeviceStatus) => Promise<Device | null>;
  onChangeWifi?: (deviceId: number, wifiId: number | null) => Promise<Device | null>;
  onEditDevice?: (device: Device) => void;
}

const STATUS_BUTTONS: Array<{
  value: DeviceStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'online',
    label: '在线正常',
    activeClass: 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600',
  },
  {
    value: 'offline',
    label: '断链 / 离线',
    activeClass: 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600',
  },
  {
    value: 'maintenance',
    label: '维护中',
    activeClass: 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500',
  },
];

export function WifiReconnectDialog({
  target,
  wifiList,
  isAdmin,
  onClose,
  onChangeStatus,
  onChangeWifi,
  onEditDevice,
}: WifiReconnectDialogProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [showPwd, setShowPwd] = useState(false);
  const [copiedField, setCopiedField] = useState<'phone' | 'ssid' | 'password' | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingWifi, setUpdatingWifi] = useState(false);

  const device = target?.device;

  useEffect(() => {
    setShowPwd(false);
    setCopiedField(null);
    if (!target || !target.ssid) {
      setQrUrl('');
      return;
    }
    let active = true;
    generateWifiQrDataUrl(target.ssid, target.password, target.securityType)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [target]);

  async function handleCopy(field: 'phone' | 'ssid' | 'password', value: string) {
    const ok = await copyText(value);
    if (ok) {
      setCopiedField(field);
      const label =
        field === 'phone' ? '手机号' : field === 'ssid' ? 'Wi-Fi 名称 (SSID)' : 'Wi-Fi 密码';
      toast.success(`已复制 ${label}`);
      setTimeout(() => setCopiedField(null), 1800);
    } else {
      toast.error('复制失败，请手动选中复制');
    }
  }

  async function handleStatus(status: DeviceStatus) {
    if (!device || !onChangeStatus || device.status === status) return;
    setUpdatingStatus(true);
    try {
      await onChangeStatus(device.id, status);
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleWifiSelect(value: string) {
    if (!device || !onChangeWifi) return;
    const nextWifiId = value === 'none' ? null : Number(value);
    if (nextWifiId === (device.wifi_id ?? null)) return;
    setUpdatingWifi(true);
    try {
      await onChangeWifi(device.id, nextWifiId);
    } finally {
      setUpdatingWifi(false);
    }
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {device ? (
              <>
                <Smartphone className="h-5 w-5 text-primary" />
                <span className="font-mono">{device.device_code}</span>
                {device.shelf_slot && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    {device.rack_name} · {device.shelf_slot}
                  </Badge>
                )}
              </>
            ) : (
              <>
                <Wifi className="h-5 w-5 text-primary" />
                Wi-Fi 重连信息与二维码
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {device
              ? '可随时标记设备状态、切换该机当前连接的 Wi-Fi，并查看对应密码或扫码重连'
              : '使用手机相机或系统 Wi-Fi 扫一扫直接连接'}
          </DialogDescription>
        </DialogHeader>

        {target && (
          <div className="space-y-4">
            {/* Device details + status + Wi-Fi selector (available to BOTH viewer & admin) */}
            {device && (
              <div className="rounded-lg border bg-muted/35 p-3 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">对应手机号</span>
                  {device.phone_number ? (
                    <button
                      type="button"
                      onClick={() => handleCopy('phone', device.phone_number)}
                      className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold hover:text-primary cursor-pointer"
                    >
                      {device.phone_number}
                      {copiedField === 'phone' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </button>
                  ) : (
                    <span className="text-muted-foreground">未填</span>
                  )}
                </div>

                {(device.model || device.notes) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-muted-foreground">
                    <span>{device.model || '未填型号'}</span>
                    {device.notes && <span className="text-foreground">{device.notes}</span>}
                  </div>
                )}

                <div className="border-t pt-2.5 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">标记设备状态</Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {STATUS_BUTTONS.map((btn) => {
                      const active = device.status === btn.value;
                      return (
                        <Button
                          key={btn.value}
                          type="button"
                          size="sm"
                          variant={active ? 'default' : 'outline'}
                          disabled={updatingStatus}
                          onClick={() => handleStatus(btn.value)}
                          className={`h-8 text-xs ${active ? btn.activeClass : ''}`}
                        >
                          {btn.value === 'online' && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {btn.value === 'offline' && <WifiOff className="h-3.5 w-3.5" />}
                          {btn.value === 'maintenance' && <Wrench className="h-3.5 w-3.5" />}
                          {btn.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t pt-2.5 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    当前使用的 Wi-Fi（切换后自动显示对应密码与二维码）
                  </Label>
                  <Select
                    value={device.wifi_id ? String(device.wifi_id) : 'none'}
                    onValueChange={handleWifiSelect}
                    disabled={updatingWifi}
                  >
                    <SelectTrigger className="h-8 bg-background text-xs">
                      <SelectValue placeholder="选择该设备连接的 Wi-Fi" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">暂未绑定 Wi-Fi</SelectItem>
                      {wifiList.map((w) => (
                        <SelectItem key={w.id} value={String(w.id)}>
                          {w.ssid} ({w.band})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Wi-Fi QR + Credentials */}
            {target.ssid ? (
              <>
                <div className="flex flex-col items-center justify-center rounded-xl border bg-white p-4">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`Wi-Fi ${target.ssid} 二维码`}
                      className="h-44 w-44 rounded-md"
                    />
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center text-muted-foreground">
                      <QrCode className="h-10 w-10 animate-pulse" />
                    </div>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    iOS / Android 相机或系统 Wi-Fi 扫一扫直接连接
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>Wi-Fi SSID</span>
                        {target.band && (
                          <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                            {target.band}
                          </Badge>
                        )}
                        <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                          {target.securityType === 'nopass' ? '无密码' : target.securityType}
                        </Badge>
                      </div>
                      <p className="truncate font-mono text-sm font-semibold mt-0.5">
                        {target.ssid}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy('ssid', target.ssid!)}
                    >
                      {copiedField === 'ssid' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      复制
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">Wi-Fi 密码</div>
                      {target.securityType === 'nopass' ? (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          开放网络（无密码）
                        </p>
                      ) : (
                        <p className="truncate font-mono text-sm font-semibold mt-0.5 select-all">
                          {showPwd ? target.password || '(空)' : '••••••••••••'}
                        </p>
                      )}
                    </div>
                    {target.securityType !== 'nopass' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setShowPwd((v) => !v)}
                          title={showPwd ? '隐藏密码' : '显示密码'}
                        >
                          {showPwd ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleCopy('password', target.password)}
                        >
                          {copiedField === 'password' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          复制密码
                        </Button>
                      </div>
                    )}
                  </div>

                  {target.location && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>路由器位置：{target.location}</span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-6 text-center text-muted-foreground">
                <WifiOff className="h-7 w-7 mb-1.5 opacity-60" />
                <p className="text-xs">暂未绑定 Wi-Fi，可在上方下拉框中直接选择</p>
              </div>
            )}

            {/* Admin-only full edit action */}
            {isAdmin && device && (
              <>
                <Separator />
                <DialogFooter className="sm:justify-between">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onEditDevice?.(device);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    编辑设备信息
                  </Button>
                  <Button variant="ghost" size="sm" onClick={onClose}>
                    完成
                  </Button>
                </DialogFooter>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
