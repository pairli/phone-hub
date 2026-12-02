import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarClock,
  Check,
  Copy,
  Eye,
  EyeOff,
  Info,
  MapPin,
  Pencil,
  PhoneCall,
  QrCode,
  Save,
  Smartphone,
  StickyNote,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Device, RackConfig, WifiNetwork, WifiSecurityType } from '@/types';
import { generateWifiQrDataUrl } from '@/lib/wifi-qr';
import { getRenewalInfo } from '@/lib/renewal';
import { copyText } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { Separator } from '@/components/ui/separator';

export type DeviceModalTab = 'info' | 'wifi' | 'notes';

export interface WifiReconnectTarget {
  ssid: string | null;
  password: string;
  securityType: WifiSecurityType;
  band?: string | null;
  location?: string | null;
  notes?: string | null;
  device?: Device;
  initialTab?: DeviceModalTab;
}

interface WifiReconnectDialogProps {
  target: WifiReconnectTarget | null;
  wifiList: WifiNetwork[];
  racks: RackConfig[];
  isAdmin: boolean;
  onClose: () => void;
  onToggleDuty?: (deviceId: number, tonightDuty: boolean) => Promise<Device | null>;
  onToggleOverdue?: (deviceId: number, isOverdue: boolean) => Promise<Device | null>;
  onToggleDamaged?: (deviceId: number, isDamaged: boolean) => Promise<Device | null>;
  onUpdateNotes?: (deviceId: number, notes: string) => Promise<Device | null>;
  onChangeWifi?: (deviceId: number, wifiId: number | null) => Promise<Device | null>;
  onMoveDevice?: (
    deviceId: number,
    targetRack: string,
    targetRow: number,
    targetCol: number
  ) => Promise<void>;
  onEditDevice?: (device: Device) => void;
  onDeleteDevice?: (device: Device) => Promise<void>;
}

export function WifiReconnectDialog({
  target,
  wifiList,
  racks,
  isAdmin,
  onClose,
  onToggleDuty,
  onToggleOverdue,
  onToggleDamaged,
  onUpdateNotes,
  onChangeWifi,
  onMoveDevice,
  onEditDevice,
  onDeleteDevice,
}: WifiReconnectDialogProps) {
  const [activeTab, setActiveTab] = useState<DeviceModalTab>('info');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [showPwd, setShowPwd] = useState(false);
  const [showLockPasscode, setShowLockPasscode] = useState(false);
  const [copiedField, setCopiedField] = useState<
    'phone' | 'lock' | 'ssid' | 'password' | null
  >(null);
  const [updatingDuty, setUpdatingDuty] = useState(false);
  const [updatingOverdue, setUpdatingOverdue] = useState(false);
  const [updatingDamaged, setUpdatingDamaged] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [updatingWifi, setUpdatingWifi] = useState(false);
  const [showMoveBox, setShowMoveBox] = useState(false);
  const [moveRack, setMoveRack] = useState('');
  const [moveRow, setMoveRow] = useState('1');
  const [moveCol, setMoveCol] = useState('1');
  const [movingPos, setMovingPos] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const device = target?.device;
  const deviceId = device?.id ?? null;

  // Reset tab only when switching to a different device / newly opened modal
  useEffect(() => {
    if (!target) return;
    setActiveTab(target.initialTab ?? (target.device ? 'info' : 'wifi'));
    setShowMoveBox(false);
  }, [deviceId, target?.initialTab, Boolean(target)]);

  useEffect(() => {
    setShowPwd(false);
    setShowLockPasscode(false);
    setCopiedField(null);
    if (target?.device) {
      setMoveRack(target.device.rack_name || racks[0]?.name || '1号手机架');
      setMoveRow(String(target.device.row_index ?? 1));
      setMoveCol(String(target.device.col_index ?? 1));
      setNotesDraft(target.device.notes ?? '');
    } else {
      setNotesDraft('');
    }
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
  }, [target, racks]);

  async function handleCopy(
    field: 'phone' | 'lock' | 'ssid' | 'password',
    value: string
  ) {
    const ok = await copyText(value);
    if (ok) {
      setCopiedField(field);
      const label =
        field === 'phone'
          ? '手机号'
          : field === 'lock'
            ? '锁屏密码'
            : field === 'ssid'
              ? 'Wi-Fi 名称 (SSID)'
              : 'Wi-Fi 密码';
      toast.success(`已复制 ${label}`);
      setTimeout(() => setCopiedField(null), 1800);
    } else {
      toast.error('复制失败，请手动选中复制');
    }
  }

  async function handleDutyToggle() {
    if (!device || !onToggleDuty) return;
    setUpdatingDuty(true);
    try {
      await onToggleDuty(device.id, !Boolean(device.tonight_duty));
    } finally {
      setUpdatingDuty(false);
    }
  }

  async function handleOverdueToggle() {
    if (!device || !onToggleOverdue) return;
    setUpdatingOverdue(true);
    try {
      await onToggleOverdue(device.id, !Boolean(device.is_overdue));
    } finally {
      setUpdatingOverdue(false);
    }
  }

  async function handleDamagedToggle() {
    if (!device || !onToggleDamaged) return;
    setUpdatingDamaged(true);
    try {
      await onToggleDamaged(device.id, !Boolean(device.is_damaged));
    } finally {
      setUpdatingDamaged(false);
    }
  }

  async function handleSaveNotes() {
    if (!device || !onUpdateNotes) return;
    const trimmed = notesDraft.trim();
    if (trimmed === (device.notes ?? '').trim()) return;
    setSavingNotes(true);
    try {
      await onUpdateNotes(device.id, trimmed);
    } finally {
      setSavingNotes(false);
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

  async function handleQuickMove(e: React.FormEvent) {
    e.preventDefault();
    if (!device || !onMoveDevice) return;
    const r = Number(moveRow);
    const c = Number(moveCol);
    if (!moveRack || !Number.isInteger(r) || r < 1 || !Number.isInteger(c) || c < 1) {
      toast.error('请填写有效的排/列号');
      return;
    }
    setMovingPos(true);
    try {
      await onMoveDevice(device.id, moveRack, r, c);
      setShowMoveBox(false);
    } finally {
      setMovingPos(false);
    }
  }

  function renderWifiCredentials() {
    if (!target) return null;
    if (!target.ssid) {
      return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-8 text-center text-muted-foreground">
          <WifiOff className="h-8 w-8 mb-2 opacity-60" />
          <p className="text-xs">暂未绑定 Wi-Fi，请在上方下拉框中选择</p>
        </div>
      );
    }
    return (
      <div className="space-y-3">
        <div className="flex flex-col items-center justify-center rounded-xl border bg-white p-3.5">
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
            用手机相机扫码即可连接
          </p>
        </div>

        <div className="space-y-2">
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

          {target.notes && (
            <div className="flex items-start gap-2 rounded-lg border border-blue-200/80 bg-blue-50/50 px-3 py-2 text-xs text-zinc-700">
              <Info className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-medium text-blue-900">Wi-Fi 备注：</span>
                <span className="whitespace-pre-wrap break-words">{target.notes}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const hasUnsavedNotes =
    Boolean(device) && notesDraft.trim() !== (device?.notes ?? '').trim();
  const hasSavedNotes = Boolean(device?.notes && device.notes.trim().length > 0);
  const renewalInfo = getRenewalInfo(device?.renewal_date);

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            {device ? (
              <>
                <Smartphone className="h-5 w-5 text-primary shrink-0" />
                <span className="font-mono">{device.device_code}</span>
                {device.shelf_slot && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    {device.rack_name} · {device.shelf_slot}
                  </Badge>
                )}
                {Boolean(device.tonight_duty) && (
                  <Badge variant="duty" className="gap-1">
                    <PhoneCall className="h-3 w-3" />
                    今晚接听
                  </Badge>
                )}
                {Boolean(device.is_damaged) && (
                  <Badge variant="secondary" className="gap-1 bg-zinc-200 text-zinc-800">
                    <Wrench className="h-3 w-3" />
                    损坏 / 维修
                  </Badge>
                )}
                {Boolean(device.is_overdue) && (
                  <Badge variant="danger" className="gap-1">
                    <AlertCircle className="h-3 w-3" />
                    欠费
                  </Badge>
                )}
                {renewalInfo.state === 'expired' && (
                  <Badge variant="danger" className="gap-1">
                    <CalendarClock className="h-3 w-3" />
                    {renewalInfo.label}
                  </Badge>
                )}
                {renewalInfo.state === 'soon' && (
                  <Badge variant="warning" className="gap-1">
                    <CalendarClock className="h-3 w-3" />
                    {renewalInfo.label}
                  </Badge>
                )}
              </>
            ) : (
              <>
                <Wifi className="h-5 w-5 text-primary shrink-0" />
                Wi-Fi 重连信息与二维码
              </>
            )}
          </DialogTitle>
          {!device && (
            <DialogDescription>用手机相机扫码即可连接</DialogDescription>
          )}
        </DialogHeader>

        {target && !device && renderWifiCredentials()}

        {target && device && (
          <div className="space-y-4">
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as DeviceModalTab)}
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="info" className="text-xs sm:text-sm">
                  <Smartphone className="h-3.5 w-3.5" />
                  基础信息
                </TabsTrigger>
                <TabsTrigger value="wifi" className="text-xs sm:text-sm">
                  <Wifi className="h-3.5 w-3.5" />
                  Wi-Fi
                </TabsTrigger>
                <TabsTrigger value="notes" className="relative text-xs sm:text-sm">
                  <StickyNote className="h-3.5 w-3.5" />
                  备注
                  {(hasSavedNotes || hasUnsavedNotes) && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        hasUnsavedNotes ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                    />
                  )}
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: Basic Info */}
              <TabsContent value="info" className="space-y-3 mt-3">
                <div className="rounded-lg border bg-muted/30 divide-y text-xs">
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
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

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">锁屏密码</span>
                    {device.lock_passcode ? (
                      <div className="inline-flex items-center gap-1">
                        <span className="font-mono text-sm font-semibold tracking-wider select-all">
                          {showLockPasscode ? device.lock_passcode : '••••••'}
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => setShowLockPasscode((v) => !v)}
                          title={showLockPasscode ? '隐藏锁屏密码' : '显示锁屏密码'}
                        >
                          {showLockPasscode ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => handleCopy('lock', device.lock_passcode)}
                          title="复制锁屏密码"
                        >
                          {copiedField === 'lock' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">未填</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">运营商</span>
                    <span className="font-medium">{device.carrier || '未填'}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">套餐</span>
                    <span className="font-medium">{device.plan_info || '未填'}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">余额</span>
                    <span className="font-mono font-medium">
                      {device.balance || '未填'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">到期 / 续费日期</span>
                    {device.renewal_date ? (
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-medium ${
                            renewalInfo.state === 'expired'
                              ? 'text-rose-600'
                              : renewalInfo.state === 'soon'
                                ? 'text-amber-700'
                                : ''
                          }`}
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {device.renewal_date}
                        </span>
                        {renewalInfo.state === 'expired' && (
                          <Badge variant="danger" className="h-5 text-[10px]">
                            {renewalInfo.label}
                          </Badge>
                        )}
                        {renewalInfo.state === 'soon' && (
                          <Badge variant="warning" className="h-5 text-[10px]">
                            {renewalInfo.label}
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">未填</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">机架位置</span>
                    <span className="font-mono font-medium">
                      {device.rack_name}
                      {device.shelf_slot ? ` · ${device.shelf_slot}` : ' · 未放槽位'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">设备型号</span>
                    <span className="font-medium">{device.model || '未填'}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="text-muted-foreground">当前 Wi-Fi</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('wifi')}
                      className={`inline-flex items-center gap-1.5 font-medium hover:underline cursor-pointer ${
                        device.wifi_ssid && device.wifi_is_available === 0
                          ? 'text-rose-600'
                          : 'text-primary'
                      }`}
                    >
                      {device.wifi_ssid && device.wifi_is_available === 0 ? (
                        <WifiOff className="h-3.5 w-3.5" />
                      ) : (
                        <Wifi className="h-3.5 w-3.5" />
                      )}
                      <span>{device.wifi_ssid || '未设置，去选择'}</span>
                      {device.wifi_ssid && device.wifi_is_available === 0 && (
                        <Badge variant="danger" className="h-4 px-1 text-[10px]">
                          不可用
                        </Badge>
                      )}
                    </button>
                  </div>
                </div>

                {/* Tonight duty, Damaged/Repair, & Admin-only Overdue toggles */}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={device.tonight_duty ? 'default' : 'outline'}
                    disabled={updatingDuty}
                    onClick={handleDutyToggle}
                    className={`w-full h-9 text-xs justify-center ${
                      device.tonight_duty
                        ? 'bg-violet-600 hover:bg-violet-700 text-white'
                        : 'border-violet-200 text-violet-700 hover:bg-violet-50'
                    }`}
                  >
                    <PhoneCall className="h-4 w-4" />
                    {device.tonight_duty ? '取消今晚接听' : '设为今晚接听'}
                  </Button>

                  {onToggleDamaged && (
                    <Button
                      type="button"
                      size="sm"
                      variant={device.is_damaged ? 'default' : 'outline'}
                      disabled={updatingDamaged}
                      onClick={handleDamagedToggle}
                      className={`w-full h-9 text-xs justify-center ${
                        device.is_damaged
                          ? 'bg-zinc-700 hover:bg-zinc-800 text-white'
                          : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <Wrench className="h-4 w-4" />
                      {device.is_damaged ? '取消维修标记' : '标记损坏 / 维修'}
                    </Button>
                  )}

                  {isAdmin && onToggleOverdue && (
                    <Button
                      type="button"
                      size="sm"
                      variant={device.is_overdue ? 'destructive' : 'outline'}
                      disabled={updatingOverdue}
                      onClick={handleOverdueToggle}
                      className={`col-span-2 w-full h-9 text-xs justify-center ${
                        device.is_overdue
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700'
                      }`}
                    >
                      <AlertCircle className="h-4 w-4" />
                      {device.is_overdue ? '取消欠费标记' : '标记欠费'}
                    </Button>
                  )}
                </div>

                {/* Quick move / swap slot */}
                {onMoveDevice && (
                  <div className="rounded-lg border bg-muted/20 p-2.5">
                    {!showMoveBox ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="w-full h-7 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setShowMoveBox(true)}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        更换机位
                      </Button>
                    ) : (
                      <form onSubmit={handleQuickMove} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs text-muted-foreground">
                            选择目标机位（已有设备会自动互换）
                          </Label>
                          <button
                            type="button"
                            onClick={() => setShowMoveBox(false)}
                            className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            收起
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <Select value={moveRack} onValueChange={setMoveRack}>
                            <SelectTrigger className="h-8 bg-background text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {racks.map((r) => (
                                <SelectItem key={r.id} value={r.name}>
                                  {r.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input
                            type="number"
                            min={1}
                            max={racks.find((r) => r.name === moveRack)?.rows ?? 20}
                            value={moveRow}
                            onChange={(e) => setMoveRow(e.target.value)}
                            placeholder="排"
                            className="h-8 bg-background text-xs"
                          />
                          <Input
                            type="number"
                            min={1}
                            max={racks.find((r) => r.name === moveRack)?.cols ?? 24}
                            value={moveCol}
                            onChange={(e) => setMoveCol(e.target.value)}
                            placeholder="列"
                            className="h-8 bg-background text-xs"
                          />
                        </div>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={movingPos}
                          className="w-full h-8 text-xs"
                        >
                          {movingPos ? '移动中...' : '确认移动 / 互换'}
                        </Button>
                      </form>
                    )}
                  </div>
                )}
              </TabsContent>

              {/* TAB 2: Wi-Fi Info & QR */}
              <TabsContent value="wifi" className="space-y-3 mt-3">
                {device.wifi_ssid && device.wifi_is_available === 0 && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      当前 Wi-Fi「<strong>{device.wifi_ssid}</strong>」已被设为不可用，请切换其他可用 Wi-Fi。
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">连接的 Wi-Fi</Label>
                  <Select
                    value={device.wifi_id ? String(device.wifi_id) : 'none'}
                    onValueChange={handleWifiSelect}
                    disabled={updatingWifi}
                  >
                    <SelectTrigger className="h-9 bg-background text-xs">
                      <SelectValue placeholder="选择 Wi-Fi" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">暂未绑定</SelectItem>
                      {wifiList.map((w) => {
                        const available = Boolean(w.is_available);
                        return (
                          <SelectItem
                            key={w.id}
                            value={String(w.id)}
                            disabled={!available}
                          >
                            {w.ssid} ({w.band})
                            {!available ? ' · 不可用' : ''}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {renderWifiCredentials()}
              </TabsContent>

              {/* TAB 3: Editable Notes */}
              <TabsContent value="notes" className="space-y-3 mt-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="device-quick-notes"
                      className="text-xs text-muted-foreground"
                    >
                      备注
                    </Label>
                    {hasUnsavedNotes && (
                      <Badge variant="warning" className="h-5 text-[10px]">
                        未保存
                      </Badge>
                    )}
                  </div>
                  <Textarea
                    id="device-quick-notes"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void handleSaveNotes();
                      }
                    }}
                    placeholder="记录接听说明、SIM 卡或交接备注..."
                    className="min-h-[160px] bg-background text-sm leading-relaxed resize-y"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Ctrl + Enter 保存
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingNotes || !hasUnsavedNotes}
                      onClick={() => void handleSaveNotes()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingNotes ? '保存中...' : '保存'}
                    </Button>
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            {/* Admin-only edit & delete footer */}
            {isAdmin && (
              <>
                <Separator />
                <DialogFooter className="sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onEditDevice?.(device);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      编辑设备
                    </Button>
                    {onDeleteDevice && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setConfirmDeleteOpen(true)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        删除设备
                      </Button>
                    )}
                  </div>
                  <Button variant="ghost" size="sm" onClick={onClose}>
                    关闭
                  </Button>
                </DialogFooter>
              </>
            )}
          </div>
        )}
      </DialogContent>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除设备「{device?.device_code}」？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后该机位会变为空位，无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={async () => {
                if (!device || !onDeleteDevice) return;
                setDeleting(true);
                try {
                  await onDeleteDevice(device);
                  setConfirmDeleteOpen(false);
                  onClose();
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? '删除中...' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
