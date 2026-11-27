import { useMemo } from 'react';
import {
  AlertTriangle,
  Plus,
  Settings2,
  Smartphone,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { Device, RackConfig } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RackVisualViewProps {
  racks: RackConfig[];
  allDevices: Device[];
  matchedDeviceIds: Set<number>;
  hasActiveFilters: boolean;
  rackFilter: string;
  isAdmin: boolean;
  onSelectDevice: (device: Device) => void;
  onAddAtSlot: (rackName: string, row: number, col: number) => void;
  onAddRack: () => void;
  onEditRack: (rack: RackConfig) => void;
}

function formatCompactPhone(phone: string): string {
  return phone.replace(/\s+/g, '');
}

export function RackVisualView({
  racks,
  allDevices,
  matchedDeviceIds,
  hasActiveFilters,
  rackFilter,
  isAdmin,
  onSelectDevice,
  onAddAtSlot,
  onAddRack,
  onEditRack,
}: RackVisualViewProps) {
  const visibleRacks = useMemo(() => {
    if (rackFilter && rackFilter !== 'all') {
      return racks.filter((r) => r.name === rackFilter);
    }
    return racks;
  }, [racks, rackFilter]);

  return (
    <div className="space-y-6">
      {/* Legend + Add Rack bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">图例：</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            在线正常
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            断链待重连
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            维护中
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-zinc-400 bg-zinc-100" />
            空槽位{isAdmin ? '（点击直接录入）' : ''}
          </span>
        </div>

        {isAdmin && (
          <Button variant="outline" size="sm" onClick={onAddRack}>
            <Plus className="h-3.5 w-3.5" />
            新增机架
          </Button>
        )}
      </div>

      {visibleRacks.map((rack) => {
        const rackDevices = allDevices.filter((d) => d.rack_name === rack.name);
        const slotMap = new Map<string, Device>();
        const unplaced: Device[] = [];

        for (const d of rackDevices) {
          if (
            d.row_index &&
            d.col_index &&
            d.row_index >= 1 &&
            d.row_index <= rack.rows &&
            d.col_index >= 1 &&
            d.col_index <= rack.cols
          ) {
            slotMap.set(`${d.row_index}-${d.col_index}`, d);
          } else {
            unplaced.push(d);
          }
        }

        const totalSlots = rack.rows * rack.cols;
        const offlineCount = rackDevices.filter((d) => d.status === 'offline').length;
        const colsArray = Array.from({ length: rack.cols }, (_, i) => i + 1);
        const rowsArray = Array.from({ length: rack.rows }, (_, i) => i + 1);

        return (
          <div
            key={rack.id}
            className="rounded-2xl border-2 border-zinc-200/90 bg-gradient-to-b from-zinc-100/80 to-zinc-50/90 shadow-xs overflow-hidden"
          >
            {/* Physical Rack Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white/90 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white text-xs font-bold">
                  {rack.rows}×{rack.cols}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold tracking-tight">{rack.name}</h3>
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      已挂载 {rackDevices.length} / {totalSlots}
                    </Badge>
                    {offlineCount > 0 && (
                      <Badge variant="danger" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        {offlineCount} 台断链
                      </Badge>
                    )}
                  </div>
                  {rack.notes && (
                    <p className="text-xs text-muted-foreground mt-0.5">{rack.notes}</p>
                  )}
                </div>
              </div>

              {isAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs text-muted-foreground"
                  onClick={() => onEditRack(rack)}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  调整排/列
                </Button>
              )}
            </div>

            {/* Perforated Rack Wall Grid */}
            <div className="overflow-x-auto p-3 sm:p-5">
              <div
                className="space-y-2.5"
                style={{
                  minWidth: `${Math.max(880, rack.cols * 116 + 56)}px`,
                }}
              >
                {/* Column Headers */}
                <div
                  className="grid items-center gap-2"
                  style={{
                    gridTemplateColumns: `48px repeat(${rack.cols}, minmax(0, 1fr))`,
                  }}
                >
                  <div className="text-center text-[11px] font-medium text-zinc-400">
                    排 \ 列
                  </div>
                  {colsArray.map((col) => (
                    <div
                      key={col}
                      className="text-center font-mono text-[11px] font-semibold text-zinc-400"
                    >
                      {String(col).padStart(2, '0')}
                    </div>
                  ))}
                </div>

                {/* Shelf Rows */}
                {rowsArray.map((row) => (
                  <div
                    key={row}
                    className="relative rounded-xl border border-zinc-200/80 bg-zinc-200/35 p-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                  >
                    {/* Decorative subtle metal rail bar behind phones */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-14 top-1/2 -translate-y-1/2 h-3 rounded-full border border-zinc-300/60 bg-white/50"
                    />

                    <div
                      className="relative grid items-stretch gap-2"
                      style={{
                        gridTemplateColumns: `44px repeat(${rack.cols}, minmax(0, 1fr))`,
                      }}
                    >
                      {/* Row label */}
                      <div className="flex flex-col items-center justify-center rounded-lg bg-white/80 border border-zinc-200/70 px-1 py-2 text-center">
                        <span className="text-[10px] text-zinc-400 leading-none">第</span>
                        <span className="font-mono text-sm font-bold text-zinc-700 leading-tight my-0.5">
                          {row}
                        </span>
                        <span className="text-[10px] text-zinc-400 leading-none">排</span>
                      </div>

                      {/* Slots across row */}
                      {colsArray.map((col) => {
                        const device = slotMap.get(`${row}-${col}`);

                        if (!device) {
                          return (
                            <button
                              key={col}
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => isAdmin && onAddAtSlot(rack.name, row, col)}
                              className={cn(
                                'group relative flex min-h-[126px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300/90 bg-white/45 p-2 text-center transition-all',
                                isAdmin
                                  ? 'hover:border-zinc-500 hover:bg-white hover:shadow-xs cursor-pointer'
                                  : 'cursor-default opacity-65'
                              )}
                              title={
                                isAdmin
                                  ? `点击在 ${rack.name} ${row}排-${col}列 录入新手机`
                                  : `${row}排-${col}列 空位`
                              }
                            >
                              <span className="font-mono text-[10px] text-zinc-400">
                                {row}-{String(col).padStart(2, '0')}
                              </span>
                              {isAdmin ? (
                                <span className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-500 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                                  <Plus className="h-3 w-3" />
                                  空位
                                </span>
                              ) : (
                                <span className="mt-1 text-[10px] text-zinc-400">空位</span>
                              )}
                            </button>
                          );
                        }

                        const isMatched = matchedDeviceIds.has(device.id);
                        const isDimmed = hasActiveFilters && !isMatched;
                        const isOffline = device.status === 'offline';
                        const isMaint = device.status === 'maintenance';

                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => onSelectDevice(device)}
                            className={cn(
                              'group relative flex min-h-[126px] flex-col justify-between rounded-xl border-2 bg-white p-2 text-left transition-all cursor-pointer shadow-xs hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              isOffline
                                ? 'border-rose-400 bg-rose-50/40 ring-1 ring-rose-200'
                                : isMaint
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : 'border-zinc-800/85 hover:border-zinc-950',
                              hasActiveFilters &&
                                isMatched &&
                                'ring-2 ring-blue-500 ring-offset-1',
                              isDimmed && 'opacity-25 scale-[0.98]'
                            )}
                            title={`${device.device_code} · 点击查看手机号与 Wi-Fi 扫码重连`}
                          >
                            {/* Phone top speaker notch cue */}
                            <div className="mx-auto mb-1 h-1 w-6 rounded-full bg-zinc-200" />

                            {/* Header: Device Code + Status Dot */}
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-xs font-bold tracking-tight text-zinc-900 truncate">
                                {device.device_code}
                              </span>
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full shrink-0',
                                  isOffline
                                    ? 'bg-rose-500 animate-pulse'
                                    : isMaint
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-500'
                                )}
                              />
                            </div>

                            {/* Phone number */}
                            <div className="my-1.5 space-y-0.5">
                              <div className="font-mono text-[11px] font-medium leading-tight tracking-tight text-zinc-700 whitespace-nowrap overflow-hidden text-ellipsis">
                                {device.phone_number
                                  ? formatCompactPhone(device.phone_number)
                                  : '未填手机号'}
                              </div>
                              {device.model && (
                                <div className="text-[10px] text-zinc-400 truncate">
                                  {device.model}
                                </div>
                              )}
                            </div>

                            {/* Wi-Fi Pill */}
                            <div
                              className={cn(
                                'mt-auto flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium',
                                isOffline
                                  ? 'bg-rose-100 text-rose-700'
                                  : device.wifi_ssid
                                    ? 'bg-zinc-100 text-zinc-700 group-hover:bg-zinc-900 group-hover:text-white transition-colors'
                                    : 'bg-zinc-100/70 text-zinc-400'
                              )}
                            >
                              {isOffline ? (
                                <WifiOff className="h-3 w-3 shrink-0" />
                              ) : isMaint ? (
                                <Wrench className="h-3 w-3 shrink-0" />
                              ) : (
                                <Wifi className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">
                                {device.wifi_ssid || '未绑定'}
                              </span>
                            </div>

                            {/* Subtle home bar */}
                            <div className="mx-auto mt-1.5 h-0.5 w-7 rounded-full bg-zinc-200" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Unplaced devices fallback */}
            {unplaced.length > 0 && (
              <div className="border-t border-zinc-200 bg-white/80 px-4 py-3 sm:px-5">
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  未分配具体排/列坐标的设备（{unplaced.length} 台）
                </p>
                <div className="flex flex-wrap gap-2">
                  {unplaced.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onSelectDevice(d)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-1.5 text-xs hover:border-zinc-900 cursor-pointer',
                        hasActiveFilters && !matchedDeviceIds.has(d.id) && 'opacity-30'
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-mono font-semibold">{d.device_code}</span>
                      <span className="font-mono text-muted-foreground">
                        {d.phone_number || '未填手机号'}
                      </span>
                      {d.wifi_ssid && <Badge variant="secondary">{d.wifi_ssid}</Badge>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
