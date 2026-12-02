import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { WifiBand, WifiNetwork, WifiSecurityType } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

interface WifiFormDialogProps {
  open: boolean;
  editing: WifiNetwork | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function WifiFormDialog({ open, editing, onClose, onSaved }: WifiFormDialogProps) {
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [securityType, setSecurityType] = useState<WifiSecurityType>('WPA');
  const [band, setBand] = useState<WifiBand>('Dual');
  const [isAvailable, setIsAvailable] = useState(true);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowPwd(false);
    if (editing) {
      setSsid(editing.ssid);
      setPassword(editing.password);
      setSecurityType(editing.security_type);
      setBand(editing.band);
      setIsAvailable(Boolean(editing.is_available));
      setLocation(editing.location);
      setNotes(editing.notes);
    } else {
      setSsid('');
      setPassword('');
      setSecurityType('WPA');
      setBand('Dual');
      setIsAvailable(true);
      setLocation('');
      setNotes('');
    }
  }, [open, editing]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ssid.trim()) {
      toast.error('请填写 Wi-Fi SSID');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ssid: ssid.trim(),
        password: securityType === 'nopass' ? '' : password,
        security_type: securityType,
        band,
        is_available: isAvailable,
        location: location.trim(),
        notes: notes.trim(),
      };
      if (editing) {
        await api.wifi.update(editing.id, payload);
        toast.success(`已更新 Wi-Fi「${payload.ssid}」，所有关联设备已自动同步`);
      } else {
        await api.wifi.create(payload);
        toast.success(`已添加 Wi-Fi「${payload.ssid}」`);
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
          <DialogTitle>{editing ? '编辑 Wi-Fi 网络' : '新增 Wi-Fi 网络'}</DialogTitle>
          <DialogDescription>
            在此统一维护 Wi-Fi SSID 与密码；修改密码后，所有绑定该网络的手机都会自动同步更新。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wifi_ssid">
              Wi-Fi 名称 (SSID) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="wifi_ssid"
              placeholder="例如：Rack-AP-01-5G"
              value={ssid}
              onChange={(e) => setSsid(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>加密方式</Label>
              <Select
                value={securityType}
                onValueChange={(v) => setSecurityType(v as WifiSecurityType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
                  <SelectItem value="WEP">WEP</SelectItem>
                  <SelectItem value="nopass">无密码（开放网络）</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>频段</Label>
              <Select value={band} onValueChange={(v) => setBand(v as WifiBand)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5G">5G</SelectItem>
                  <SelectItem value="2.4G">2.4G</SelectItem>
                  <SelectItem value="Dual">双频 (2.4G / 5G)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>状态</Label>
              <Select
                value={isAvailable ? 'available' : 'unavailable'}
                onValueChange={(v) => setIsAvailable(v === 'available')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">可用</SelectItem>
                  <SelectItem value="unavailable">不可用（禁止选择）</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {securityType !== 'nopass' && (
            <div className="space-y-1.5">
              <Label htmlFor="wifi_password">Wi-Fi 密码</Label>
              <div className="relative">
                <Input
                  id="wifi_password"
                  type={showPwd ? 'text' : 'password'}
                  placeholder="请输入 Wi-Fi 连接密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="wifi_location">路由器 / AP 物理位置</Label>
            <Input
              id="wifi_location"
              placeholder="例如：机房 1 号架顶部"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wifi_notes">备注</Label>
            <Textarea
              id="wifi_notes"
              placeholder="例如：并发上限、路由器后台地址或注意事项"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中...' : editing ? '保存修改' : '确认添加'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
