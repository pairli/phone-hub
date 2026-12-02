import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import type { WifiNetwork } from '@/types';
import { copyText } from '@/lib/utils';
import type { WifiReconnectTarget } from './WifiReconnectDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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

interface WifiManagerViewProps {
  wifiList: WifiNetwork[];
  isAdmin: boolean;
  onAddWifi: () => void;
  onEditWifi: (wifi: WifiNetwork) => void;
  onToggleAvailability: (wifi: WifiNetwork, isAvailable: boolean) => Promise<void>;
  onDeleteWifi: (wifi: WifiNetwork) => Promise<void>;
  onOpenQr: (target: WifiReconnectTarget) => void;
  onSelectWifiDevices: (wifiId: number) => void;
}

export function WifiManagerView({
  wifiList,
  isAdmin,
  onAddWifi,
  onEditWifi,
  onToggleAvailability,
  onDeleteWifi,
  onOpenQr,
  onSelectWifiDevices,
}: WifiManagerViewProps) {
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set());
  const [deletingWifi, setDeletingWifi] = useState<WifiNetwork | null>(null);

  function toggleReveal(id: number) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCopy(label: string, text: string) {
    const ok = await copyText(text);
    if (ok) toast.success(`已复制 ${label}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">公司机架 Wi-Fi 密码库</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            统一管理所有路由器 SSID 与密码；断链时点击「二维码」或「复制密码」即可快速重连。
          </p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={onAddWifi}>
            <Plus className="h-4 w-4" />
            新增 Wi-Fi
          </Button>
        )}
      </div>

      {wifiList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Wifi className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="text-sm font-medium">尚未登记任何 Wi-Fi 网络</p>
            <p className="text-xs text-muted-foreground mt-1">
              {isAdmin ? '点击右上角「新增 Wi-Fi」录入路由器 SSID 和密码' : '请联系管理员添加'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {wifiList.map((wifi) => {
            const isRevealed = revealedIds.has(wifi.id);
            const available = Boolean(wifi.is_available);
            return (
              <Card
                key={wifi.id}
                className={`flex flex-col justify-between ${
                  !available ? 'border-rose-300 bg-rose-50/25' : ''
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="flex items-center gap-2 text-base">
                        {available ? (
                          <Wifi className="h-4 w-4 text-primary shrink-0" />
                        ) : (
                          <WifiOff className="h-4 w-4 text-rose-600 shrink-0" />
                        )}
                        <span
                          className={`truncate font-mono ${
                            !available ? 'text-muted-foreground line-through' : ''
                          }`}
                        >
                          {wifi.ssid}
                        </span>
                      </CardTitle>
                      {wifi.location && (
                        <CardDescription className="flex items-center gap-1 mt-1.5 text-xs">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{wifi.location}</span>
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                      <Badge variant={available ? 'success' : 'danger'}>
                        {available ? '可用' : '不可用'}
                      </Badge>
                      <Badge variant="secondary">{wifi.band}</Badge>
                      <Badge variant="outline">
                        {wifi.security_type === 'nopass' ? '无密码' : wifi.security_type}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pb-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-muted-foreground">连接密码</div>
                      {wifi.security_type === 'nopass' ? (
                        <div className="text-xs text-muted-foreground">开放网络</div>
                      ) : (
                        <div className="font-mono text-sm font-medium truncate select-all">
                          {isRevealed ? wifi.password || '(空)' : '••••••••••••'}
                        </div>
                      )}
                    </div>
                    {wifi.security_type !== 'nopass' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => toggleReveal(wifi.id)}
                          title={isRevealed ? '隐藏密码' : '显示密码'}
                        >
                          {isRevealed ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => handleCopy(`${wifi.ssid} 密码`, wifi.password)}
                          title="复制密码"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {wifi.notes && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {wifi.notes}
                    </p>
                  )}
                </CardContent>

                <CardFooter className="flex items-center justify-between gap-2 border-t pt-3">
                  <button
                    type="button"
                    onClick={() => onSelectWifiDevices(wifi.id)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>已连接 {wifi.device_count} 台手机</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      onClick={() =>
                        onOpenQr({
                          ssid: wifi.ssid,
                          password: wifi.password,
                          securityType: wifi.security_type,
                          band: wifi.band,
                          location: wifi.location,
                          notes: wifi.notes,
                        })
                      }
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      二维码
                    </Button>

                    {isAdmin && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className={`h-7 px-2 text-xs ${
                            available
                              ? 'border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                          onClick={() => void onToggleAvailability(wifi, !available)}
                          title={available ? '设为不可用（禁止手机选择）' : '恢复可用'}
                        >
                          {available ? (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              停用
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              启用
                            </>
                          )}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => onEditWifi(wifi)}
                          title="编辑 Wi-Fi"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => setDeletingWifi(wifi)}
                          title="删除 Wi-Fi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <AlertDialog
        open={Boolean(deletingWifi)}
        onOpenChange={(open) => !open && setDeletingWifi(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除 Wi-Fi「{deletingWifi?.ssid}」？</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingWifi && deletingWifi.device_count > 0
                ? `当前仍有 ${deletingWifi.device_count} 台手机关联此 Wi-Fi，删除后这些设备将变为「未绑定 Wi-Fi」状态。`
                : '删除后无法恢复。'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (deletingWifi) {
                  await onDeleteWifi(deletingWifi);
                  setDeletingWifi(null);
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
