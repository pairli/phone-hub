import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  GripHorizontal,
  PhoneCall,
  Plus,
  Settings2,
  Smartphone,
  Wifi,
  WifiOff,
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
  onMoveDevice: (
    deviceId: number,
    targetRack: string,
    targetRow: number,
    targetCol: number
  ) => Promise<void>;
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
  onMoveDevice,
  onAddRack,
  onEditRack,
}: RackVisualViewProps) {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  const visibleRacks = useMemo(() => {
    if (rackFilter && rackFilter !== 'all') {
      return racks.filter((r) => r.name === rackFilter);
    }
    return racks;
  }, [racks, rackFilter]);

  function handleDragStart(e: React.DragEvent, device: Device) {
    if (moving) {
      e.preventDefault();
      return;
    }
    setDraggingId(device.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(device.id));
  }

  function handleDragOver(e: React.DragEvent, slotKey: string) {
    if (draggingId === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverKey !== slotKey) {
      setDragOverKey(slotKey);
    }
  }

  function handleDragLeave(e: React.DragEvent, slotKey: string) {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverKey === slotKey) {
      setDragOverKey(null);
    }
  }

  async function handleDrop(
    e: React.DragEvent,
    targetRack: string,
    targetRow: number,
    targetCol: number
  ) {
    e.preventDefault();
    setDragOverKey(null);
    if (moving) return;

    const rawId = e.dataTransfer.getData('text/plain');
    const sourceId = draggingId ?? (rawId ? Number(rawId) : null);
    setDraggingId(null);

    if (!sourceId || !Number.isInteger(sourceId)) return;

    const sourceDevice = allDevices.find((d) => d.id === sourceId);
    if (
      sourceDevice &&
      sourceDevice.rack_name === targetRack &&
      sourceDevice.row_index === targetRow &&
      sourceDevice.col_index === targetCol
    ) {
      return;
    }

    setMoving(true);
    try {
      await onMoveDevice(sourceId, targetRack, targetRow, targetCol);
    } finally {
      setMoving(false);
    }
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDragOverKey(null);
  }

  return (
    <div className="space-y-6">
      {/* Legend + Add Rack bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">图例：</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border-2 border-zinc-800 bg-white" />
            在位手机
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-1.5 py-0.5 text-violet-700 font-medium">
            <PhoneCall className="h-3 w-3" />
            今晚接听
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-zinc-400 bg-zinc-100" />
            空槽位{isAdmin ? '（点击录入 / 拖入移动）' : '（可拖入移动）'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-blue-700 font-medium">
            <ArrowLeftRight className="h-3 w-3" />
            拖拽手机可移动槽位或互换位置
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
        const dutyCount = rackDevices.filter((d) => Boolean(d.tonight_duty)).length;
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
                    {dutyCount > 0 && (
                      <Badge variant="duty" className="gap-1">
                        <PhoneCall className="h-3 w-3" />
                        今晚接听 {dutyCount} 台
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
                        const slotKey = `${rack.name}::${row}-${col}`;
                        const device = slotMap.get(`${row}-${col}`);
                        const isDragOver = dragOverKey === slotKey;

                        if (!device) {
                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() => isAdmin && onAddAtSlot(rack.name, row, col)}
                              onDragOver={(e) => handleDragOver(e, slotKey)}
                              onDragLeave={(e) => handleDragLeave(e, slotKey)}
                              onDrop={(e) => void handleDrop(e, rack.name, row, col)}
                              className={cn(
                                'group relative flex min-h-[126px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300/90 bg-white/45 p-2 text-center transition-all',
                                isAdmin
                                  ? 'hover:border-zinc-500 hover:bg-white hover:shadow-xs cursor-pointer'
                                  : 'cursor-default opacity-75',
                                isDragOver &&
                                  'border-2 border-blue-500 bg-blue-50/85 opacity-100 scale-[1.02] shadow-sm'
                              )}
                              title={
                                isAdmin
                                  ? `点击在 ${rack.name} ${row}排-${col}列 录入新手机，或拖入已有手机`
                                  : `${row}排-${col}列 空位（可将手机拖到此位）`
                              }
                            >
                              <span className="font-mono text-[10px] text-zinc-400">
                                {row}-{String(col).padStart(2, '0')}
                              </span>
                              {isDragOver ? (
                                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-medium text-white">
                                  放到此位
                                </span>
                              ) : isAdmin ? (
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
                        const isDuty = Boolean(device.tonight_duty);
                        const isDraggingSelf = draggingId === device.id;
                        const isSwapTarget = isDragOver && !isDraggingSelf;

                        return (
                          <button
                            key={col}
                            type="button"
                            draggable={!moving}
                            onDragStart={(e) => handleDragStart(e, device)}
                            onDragOver={(e) => handleDragOver(e, slotKey)}
                            onDragLeave={(e) => handleDragLeave(e, slotKey)}
                            onDrop={(e) => void handleDrop(e, rack.name, row, col)}
                            onDragEnd={handleDragEnd}
                            onClick={() => onSelectDevice(device)}
                            className={cn(
                              'group relative flex min-h-[126px] flex-col justify-between rounded-xl border-2 bg-white p-2 text-left transition-all shadow-xs hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-grab active:cursor-grabbing',
                              isDuty
                                ? 'border-violet-500 bg-violet-50/35 ring-1 ring-violet-200 hover:border-violet-600'
                                : 'border-zinc-800/85 hover:border-zinc-950',
                              hasActiveFilters &&
                                isMatched &&
                                'ring-2 ring-blue-500 ring-offset-1',
                              isDimmed && 'opacity-25 scale-[0.98]',
                              isDraggingSelf && 'opacity-35 scale-95 border-dashed',
                              isSwapTarget &&
                                'border-blue-500 ring-2 ring-blue-500 ring-offset-1 bg-blue-50/70 scale-[1.02]'
                            )}
                            title={`${device.device_code}${isDuty ? ' [今晚接听]' : ''} · 点击查看 Wi-Fi/扫码重连，拖动可移动或互换机位`}
                          >
                            {/* Swap indicator overlay while hovering another phone */}
                            {isSwapTarget && (
                              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[10px] bg-blue-600/15 backdrop-blur-[1px]">
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
                                  <ArrowLeftRight className="h-3 w-3" />
                                  互换位置
                                </span>
                              </div>
                            )}

                            {/* Phone top drag grip / Tonight Duty ribbon */}
                            {isDuty ? (
                              <div className="mb-1 flex items-center justify-center gap-1 rounded-md bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                <PhoneCall className="h-2.5 w-2.5 shrink-0" />
                                <span>今晚接听</span>
                              </div>
                            ) : (
                              <div className="mx-auto mb-1 flex items-center justify-center">
                                <GripHorizontal className="h-3 w-4 text-zinc-300 group-hover:text-zinc-500 transition-colors" />
                              </div>
                            )}

                            {/* Header: Device Code */}
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-xs font-bold tracking-tight text-zinc-900 truncate">
                                {device.device_code}
                              </span>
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
                                device.wifi_ssid
                                  ? 'bg-zinc-100 text-zinc-700 group-hover:bg-zinc-900 group-hover:text-white transition-colors'
                                  : 'bg-zinc-100/70 text-zinc-400'
                              )}
                            >
                              {device.wifi_ssid ? (
                                <Wifi className="h-3 w-3 shrink-0" />
                              ) : (
                                <WifiOff className="h-3 w-3 shrink-0" />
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

            {/* Unplaced devices fallback (draggable into rack slots too!) */}
            {unplaced.length > 0 && (
              <div className="border-t border-zinc-200 bg-white/80 px-4 py-3 sm:px-5">
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  未分配具体排/列坐标的设备（{unplaced.length} 台，可直接拖入上方槽位）
                </p>
                <div className="flex flex-wrap gap-2">
                  {unplaced.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      draggable={!moving}
                      onDragStart={(e) => handleDragStart(e, d)}
                      onDragEnd={handleDragEnd}
                      onClick={() => onSelectDevice(d)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-1.5 text-xs hover:border-zinc-900 select-none cursor-grab active:cursor-grabbing',
                        hasActiveFilters && !matchedDeviceIds.has(d.id) && 'opacity-30',
                        draggingId === d.id && 'opacity-40 border-dashed'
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
