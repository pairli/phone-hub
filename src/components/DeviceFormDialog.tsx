import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Device, RackConfig, WifiNetwork } from '@/types';
import { Button } from '@/components/ui/button';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export interface PrefillSlot {
  rackName: string;
  row: number;
  col: number;
}

interface DeviceFormDialogProps {
  open: boolean;
  editing: Device | null;
  prefillSlot: PrefillSlot | null;
  wifiList: WifiNetwork[];
  racks: RackConfig[];
  existingCarriers: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDelete?: (device: Device) => Promise<void>;
}

export function DeviceFormDialog({
  open,
  editing,
  prefillSlot,
  wifiList,
  racks,
  existingCarriers,
  onClose,
  onSaved,
  onDelete,
}: DeviceFormDialogProps) {
  const [deviceCode, setDeviceCode] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [lockPasscode, setLockPasscode] = useState('');
  const [carrier, setCarrier] = useState('');
  const [planInfo, setPlanInfo] = useState('');
  const [balance, setBalance] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [rackName, setRackName] = useState('1号手机架');
  const [rowIndex, setRowIndex] = useState<string>('');
  const [colIndex, setColIndex] = useState<string>('');
  const [wifiId, setWifiId] = useState<string>('none');
  const [model, setModel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const selectedRack = racks.find((r) => r.name === rackName) ?? racks[0];

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setDeviceCode(editing.device_code);
      setPhoneNumber(editing.phone_number);
      setLockPasscode(editing.lock_passcode ?? '');
      setCarrier(editing.carrier ?? '');
      setPlanInfo(editing.plan_info ?? '');
      setBalance(editing.balance ?? '');
      setRenewalDate(editing.renewal_date ?? '');
      setRackName(editing.rack_name);
      setRowIndex(editing.row_index ? String(editing.row_index) : '');
      setColIndex(editing.col_index ? String(editing.col_index) : '');
      setWifiId(editing.wifi_id ? String(editing.wifi_id) : 'none');
      setModel(editing.model);
      setNotes(editing.notes);
    } else if (prefillSlot) {
      setDeviceCode(`R${prefillSlot.row}-${String(prefillSlot.col).padStart(2, '0')}`);
      setPhoneNumber('');
      setLockPasscode('');
      setCarrier('');
      setPlanInfo('');
      setBalance('');
      setRenewalDate('');
      setRackName(prefillSlot.rackName);
      setRowIndex(String(prefillSlot.row));
      setColIndex(String(prefillSlot.col));
      const firstAvailableWifi = wifiList.find((w) => Boolean(w.is_available));
      setWifiId(firstAvailableWifi ? String(firstAvailableWifi.id) : 'none');
      setModel('');
      setNotes('');
    } else {
      setDeviceCode('');
      setPhoneNumber('');
      setLockPasscode('');
      setCarrier('');
      setPlanInfo('');
      setBalance('');
      setRenewalDate('');
      setRackName(racks[0]?.name || '1号手机架');
      setRowIndex('');
      setColIndex('');
      const firstAvailableWifi = wifiList.find((w) => Boolean(w.is_available));
      setWifiId(firstAvailableWifi ? String(firstAvailableWifi.id) : 'none');
      setModel('');
      setNotes('');
    }
  }, [open, editing, prefillSlot, racks, wifiList]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!deviceCode.trim()) {
      toast.error('请填写设备编号');
      return;
    }

    const rNum = rowIndex ? Number(rowIndex) : null;
    const cNum = colIndex ? Number(colIndex) : null;
    const shelfSlot =
      rNum && cNum ? `${rNum}排-${String(cNum).padStart(2, '0')}` : '';

    setSaving(true);
    try {
      const payload = {
        device_code: deviceCode.trim(),
        phone_number: phoneNumber.trim(),
        lock_passcode: lockPasscode.trim(),
        carrier: carrier.trim(),
        plan_info: planInfo.trim(),
        balance: balance.trim(),
        renewal_date: renewalDate.trim(),
        rack_name: rackName.trim() || '1号手机架',
        shelf_slot: shelfSlot,
        row_index: rNum,
        col_index: cNum,
        wifi_id: wifiId === 'none' ? null : Number(wifiId),
        model: model.trim(),
        status: editing?.status ?? ('online' as const),
        notes: notes.trim(),
      };

      if (editing) {
        await api.devices.update(editing.id, payload);
        toast.success(`已更新设备 ${payload.device_code}`);
      } else {
        await api.devices.create(payload);
        toast.success(`已添加设备 ${payload.device_code}`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑手机设备' : '新增机架手机'}</DialogTitle>
          <DialogDescription>
            指定机架与排/列坐标后，手机会直接显示在实物机架看板的对应槽位上。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="device_code">
                设备编号 <span className="text-destructive">*</span>
              </Label>
              <Input
                id="device_code"
                placeholder="例如：R1-08"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone_number">手机号</Label>
              <Input
                id="phone_number"
                placeholder="例如：13800138001"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>所在机架</Label>
              <Select value={rackName} onValueChange={setRackName}>
                <SelectTrigger>
                  <SelectValue placeholder="选择机架" />
                </SelectTrigger>
                <SelectContent>
                  {racks.map((r) => (
                    <SelectItem key={r.id} value={r.name}>
                      {r.name} ({r.rows}×{r.cols})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="row_index">
                第几排（1-{selectedRack?.rows ?? 5}）
              </Label>
              <Input
                id="row_index"
                type="number"
                min={1}
                max={selectedRack?.rows ?? 20}
                placeholder="如 1"
                value={rowIndex}
                onChange={(e) => setRowIndex(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="col_index">
                第几列（1-{selectedRack?.cols ?? 9}）
              </Label>
              <Input
                id="col_index"
                type="number"
                min={1}
                max={selectedRack?.cols ?? 24}
                placeholder="如 8"
                value={colIndex}
                onChange={(e) => setColIndex(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="carrier">卡片运营商</Label>
              <Input
                id="carrier"
                list="carrier-suggestions"
                placeholder="如 Ultra Mobile / T-Mobile"
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
              />
              <datalist id="carrier-suggestions">
                {existingCarriers.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan_info">套餐</Label>
              <Input
                id="plan_info"
                placeholder="如 $3/月 PayGo"
                value={planInfo}
                onChange={(e) => setPlanInfo(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="balance">余额</Label>
              <Input
                id="balance"
                placeholder="如 $12.50 或 ¥30"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="renewal_date">到期 / 续费日期</Label>
              <Input
                id="renewal_date"
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="lock_passcode">锁屏密码（可选）</Label>
              <Input
                id="lock_passcode"
                placeholder="例如：123456"
                value={lockPasscode}
                onChange={(e) => setLockPasscode(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="model">手机型号（可选）</Label>
              <Input
                id="model"
                placeholder="例如：iPhone 8 Plus / Redmi Note 13"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>连接的 Wi-Fi</Label>
            <Select value={wifiId} onValueChange={setWifiId}>
              <SelectTrigger>
                <SelectValue placeholder="选择 Wi-Fi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">暂未绑定 Wi-Fi</SelectItem>
                {wifiList.map((w) => {
                  const available = Boolean(w.is_available);
                  const isCurrentEditingWifi = editing?.wifi_id === w.id;
                  return (
                    <SelectItem
                      key={w.id}
                      value={String(w.id)}
                      disabled={!available && !isCurrentEditingWifi}
                    >
                      {w.ssid} ({w.band})
                      {!available ? ' · 不可用' : ''}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">备注</Label>
            <Textarea
              id="notes"
              placeholder="例如：业务用途、SIM 卡状态、重连注意事项等"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className={editing && onDelete ? 'sm:justify-between' : undefined}>
            {editing && onDelete && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                删除设备
              </Button>
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? '保存中...' : editing ? '保存修改' : '确认添加'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除设备「{editing?.device_code}」？</AlertDialogTitle>
            <AlertDialogDescription>
              将永久移除该设备记录（手机号：{editing?.phone_number || '未填'}），此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={async () => {
                if (!editing || !onDelete) return;
                setDeleting(true);
                try {
                  await onDelete(editing);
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
