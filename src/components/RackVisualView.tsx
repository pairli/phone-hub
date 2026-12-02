import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Columns3,
  GripHorizontal,
  Grid3x3,
  PhoneCall,
  Plus,
  Settings2,
  Smartphone,
  StickyNote,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { Device, RackConfig } from '@/types';
import { getRenewalInfo } from '@/lib/renewal';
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
  // On narrow phones (< md), default to 3-col per row (zero horizontal scroll), with instant toggle to 5x9 panorama
  const [mobileLayout, setMobileLayout] = useState<'compact' | 'panorama'>('compact');
  const [activeRackIndex, setActiveRackIndex] = useState(0);

  const visibleRacks = useMemo(() => {
    if (rackFilter && rackFilter !== 'all') {
      const filtered = racks.filter((r) => r.name === rackFilter);
      if (filtered.length > 0) return filtered;
    }
    return racks;
  }, [racks, rackFilter]);

  // Keep activeRackIndex within bounds whenever racks or rackFilter changes
  useEffect(() => {
    if (activeRackIndex >= visibleRacks.length) {
      setActiveRackIndex(0);
    }
  }, [visibleRacks.length, activeRackIndex]);

  const currentRack = visibleRacks[activeRackIndex] ?? visibleRacks[0];
  const hasMultipleRacks = visibleRacks.length > 1;
  const prevRack = hasMultipleRacks
    ? visibleRacks[(activeRackIndex - 1 + visibleRacks.length) % visibleRacks.length]
    : null;
  const nextRack = hasMultipleRacks
    ? visibleRacks[(activeRackIndex + 1) % visibleRacks.length]
    : null;

  function goPrevRack() {
    if (!hasMultipleRacks) return;
    setActiveRackIndex((idx) => (idx - 1 + visibleRacks.length) % visibleRacks.length);
  }

  function goNextRack() {
    if (!hasMultipleRacks) return;
    setActiveRackIndex((idx) => (idx + 1) % visibleRacks.length);
  }

  // Keyboard Left / Right arrow switching when not typing in an input/dialog
  useEffect(() => {
    if (!hasMultipleRacks) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveRackIndex((idx) => (idx - 1 + visibleRacks.length) % visibleRacks.length);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveRackIndex((idx) => (idx + 1) % visibleRacks.length);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasMultipleRacks, visibleRacks.length]);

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
    <div className="relative space-y-4 sm:space-y-6">
      {/* Desktop wide-screen high-contrast floating Left / Right Rack Switch Arrows */}
      {visibleRacks.length > 0 && (
        <>
          <button
            type="button"
            disabled={!hasMultipleRacks}
            onClick={goPrevRack}
            title={
              prevRack
                ? `切换到上一个机架：${prevRack.name} (快捷键 ←)`
                : '当前仅 1 个机架，新增更多机架后可左右切换'
            }
            aria-label="上一个机架"
            className={cn(
              'hidden xl:flex fixed left-3 2xl:left-6 top-1/2 -translate-y-1/2 z-30 flex-col items-center justify-center gap-1.5 w-16 py-6 rounded-2xl border-2 transition-all',
              hasMultipleRacks
                ? 'border-zinc-900 bg-zinc-900 text-white shadow-xl ring-4 ring-white/80 hover:bg-zinc-800 hover:scale-105 active:scale-95 cursor-pointer'
                : 'border-zinc-300 bg-white/85 text-zinc-400 shadow-sm opacity-60 cursor-not-allowed'
            )}
          >
            <ChevronLeft className="h-7 w-7 stroke-[2.5]" />
            <span className="text-[11px] font-semibold leading-none">
              {hasMultipleRacks ? '上一架' : '1/1'}
            </span>
            {prevRack && (
              <span className="max-w-[54px] truncate text-[10px] text-zinc-300 leading-tight px-1">
                {prevRack.name}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={!hasMultipleRacks}
            onClick={goNextRack}
            title={
              nextRack
                ? `切换到下一个机架：${nextRack.name} (快捷键 →)`
                : '当前仅 1 个机架，新增更多机架后可左右切换'
            }
            aria-label="下一个机架"
            className={cn(
              'hidden xl:flex fixed right-3 2xl:right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-center justify-center gap-1.5 w-16 py-6 rounded-2xl border-2 transition-all',
              hasMultipleRacks
                ? 'border-zinc-900 bg-zinc-900 text-white shadow-xl ring-4 ring-white/80 hover:bg-zinc-800 hover:scale-105 active:scale-95 cursor-pointer'
                : 'border-zinc-300 bg-white/85 text-zinc-400 shadow-sm opacity-60 cursor-not-allowed'
            )}
          >
            <ChevronRight className="h-7 w-7 stroke-[2.5]" />
            <span className="text-[11px] font-semibold leading-none">
              {hasMultipleRacks ? '下一架' : '1/1'}
            </span>
            {nextRack && (
              <span className="max-w-[54px] truncate text-[10px] text-zinc-300 leading-tight px-1">
                {nextRack.name}
              </span>
            )}
          </button>
        </>
      )}

      {/* Legend + mobile layout switch + Add Rack bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] sm:text-xs text-muted-foreground">
          <span className="font-medium text-foreground hidden sm:inline">图例：</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs border-2 border-zinc-800 bg-white" />
            在位手机
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-1.5 py-0.5 text-violet-700 font-medium">
            <PhoneCall className="h-3 w-3" />
            今晚接听
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-rose-700 font-medium">
            <AlertCircle className="h-3 w-3" />
            欠费 / 已过期
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-amber-800 font-medium">
            <CalendarClock className="h-3 w-3" />
            临期(7天内)
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-200 px-1.5 py-0.5 text-zinc-700 font-medium">
            <Wrench className="h-3 w-3" />
            损坏/维修
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-zinc-400 bg-zinc-100" />
            空槽位
          </span>
          <span className="hidden md:inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-blue-700 font-medium">
            <ArrowLeftRight className="h-3 w-3" />
            支持拖拽换位
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile-only layout mode switcher */}
          <div className="inline-flex md:hidden rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              variant={mobileLayout === 'compact' ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setMobileLayout('compact')}
            >
              <Grid3x3 className="h-3 w-3" />
              分排网格
            </Button>
            <Button
              type="button"
              variant={mobileLayout === 'panorama' ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setMobileLayout('panorama')}
            >
              <Columns3 className="h-3 w-3" />
              横滑全景
            </Button>
          </div>

          {isAdmin && (
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onAddRack}>
              <Plus className="h-3.5 w-3.5" />
              新增机架
            </Button>
          )}
        </div>
      </div>

      {currentRack &&
        [currentRack].map((rack) => {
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
          const overdueCount = rackDevices.filter((d) => Boolean(d.is_overdue)).length;
          const damagedCount = rackDevices.filter((d) => Boolean(d.is_damaged)).length;
          const expiringCount = rackDevices.filter((d) => {
            const r = getRenewalInfo(d.renewal_date);
            return r.state === 'expired' || r.state === 'soon';
          }).length;
          const colsArray = Array.from({ length: rack.cols }, (_, i) => i + 1);
          const rowsArray = Array.from({ length: rack.rows }, (_, i) => i + 1);

          return (
            <div
              key={rack.id}
              className="rounded-xl sm:rounded-2xl border-2 border-zinc-200/90 bg-gradient-to-b from-zinc-100/80 to-zinc-50/90 shadow-xs overflow-hidden"
            >
              {/* Physical Rack Top Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white/90 px-3 py-2.5 sm:px-5 sm:py-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white text-xs font-bold">
                    {rack.rows}×{rack.cols}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h3 className="text-sm sm:text-base font-bold tracking-tight">
                        {rack.name}
                      </h3>
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        {rackDevices.length}/{totalSlots}
                      </Badge>
                      {dutyCount > 0 && (
                        <Badge variant="duty" className="gap-1 text-[11px]">
                          <PhoneCall className="h-3 w-3" />
                          今晚 {dutyCount} 台
                        </Badge>
                      )}
                      {overdueCount > 0 && (
                        <Badge variant="danger" className="gap-1 text-[11px]">
                          <AlertCircle className="h-3 w-3" />
                          欠费 {overdueCount} 台
                        </Badge>
                      )}
                      {expiringCount > 0 && (
                        <Badge variant="warning" className="gap-1 text-[11px]">
                          <CalendarClock className="h-3 w-3" />
                          到期提醒 {expiringCount} 台
                        </Badge>
                      )}
                      {damagedCount > 0 && (
                        <Badge variant="secondary" className="gap-1 text-[11px] bg-zinc-200 text-zinc-800">
                          <Wrench className="h-3 w-3" />
                          维修 {damagedCount} 台
                        </Badge>
                      )}
                    </div>
                    {rack.notes && (
                      <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">
                        {rack.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Prominent Inline Rack Switcher (works great on all screen sizes & mobile) */}
                  {hasMultipleRacks && (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        className="h-8 px-2.5 text-xs shadow-xs"
                        onClick={goPrevRack}
                        title={prevRack ? `上一个：${prevRack.name}` : '上一个机架'}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span className="hidden sm:inline">上一架</span>
                      </Button>

                      <div className="hidden md:inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5">
                        {visibleRacks.map((r, idx) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setActiveRackIndex(idx)}
                            className={cn(
                              'rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                              idx === activeRackIndex
                                ? 'bg-white text-zinc-900 shadow-xs'
                                : 'text-zinc-500 hover:text-zinc-900'
                            )}
                          >
                            {r.name}
                          </button>
                        ))}
                      </div>

                      <span className="md:hidden px-1 font-mono text-xs font-semibold text-zinc-700 select-none">
                        {activeRackIndex + 1} / {visibleRacks.length}
                      </span>

                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        className="h-8 px-2.5 text-xs shadow-xs"
                        onClick={goNextRack}
                        title={nextRack ? `下一个：${nextRack.name}` : '下一个机架'}
                      >
                        <span className="hidden sm:inline">下一架</span>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}

                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-xs text-muted-foreground shrink-0"
                      onClick={() => onEditRack(rack)}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">调整排/列</span>
                    </Button>
                  )}
                </div>
              </div>

            {/* MOBILE COMPACT MODE (< md when mobileLayout === 'compact'): 3-column grid per row, zero horizontal scrolling! */}
            {mobileLayout === 'compact' && (
              <div className="md:hidden p-2.5 space-y-3">
                {rowsArray.map((row) => {
                  const rowOccupied = colsArray.filter((c) =>
                    slotMap.has(`${row}-${c}`)
                  ).length;
                  return (
                    <div
                      key={row}
                      className="rounded-xl border border-zinc-200/80 bg-white/75 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-xs font-bold text-zinc-700">
                          第 {row} 排
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {rowOccupied} / {rack.cols} 台
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {colsArray.map((col) => {
                          const device = slotMap.get(`${row}-${col}`);
                          if (!device) {
                            return (
                              <button
                                key={col}
                                type="button"
                                onClick={() =>
                                  isAdmin && onAddAtSlot(rack.name, row, col)
                                }
                                className={cn(
                                  'flex min-h-[82px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300/90 bg-zinc-50/70 p-1.5 text-center',
                                  isAdmin
                                    ? 'active:bg-zinc-100 cursor-pointer'
                                    : 'opacity-55 cursor-default'
                                )}
                              >
                                <span className="font-mono text-[10px] text-zinc-400">
                                  {row}-{String(col).padStart(2, '0')}
                                </span>
                                <span className="text-[10px] text-zinc-400 mt-1">
                                  {isAdmin ? '+ 空位' : '空位'}
                                </span>
                              </button>
                            );
                          }

                          const isMatched = matchedDeviceIds.has(device.id);
                          const isDimmed = hasActiveFilters && !isMatched;
                          const isDuty = Boolean(device.tonight_duty);
                          const isOverdue = Boolean(device.is_overdue);
                          const isDamaged = Boolean(device.is_damaged);
                          const renewal = getRenewalInfo(device.renewal_date);
                          const isExpired = renewal.state === 'expired';
                          const isExpiringSoon = renewal.state === 'soon';

                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() => onSelectDevice(device)}
                              className={cn(
                                'flex min-h-[82px] flex-col justify-between rounded-lg border-2 bg-white p-1.5 text-left shadow-xs active:scale-[0.98] transition-all cursor-pointer',
                                isDamaged
                                  ? 'border-dashed border-zinc-500 bg-zinc-100/90'
                                  : isOverdue || isExpired
                                    ? 'border-rose-500 bg-rose-50/45'
                                    : isExpiringSoon
                                      ? 'border-amber-500 bg-amber-50/45'
                                      : isDuty
                                        ? 'border-violet-500 bg-violet-50/40'
                                        : 'border-zinc-800/85',
                                hasActiveFilters &&
                                  isMatched &&
                                  'ring-2 ring-blue-500 ring-offset-1',
                                isDimmed && 'opacity-25'
                              )}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[11px] font-bold text-zinc-900 truncate">
                                  {device.device_code}
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {device.notes && (
                                    <StickyNote className="h-2.5 w-2.5 text-amber-500" />
                                  )}
                                  {isDamaged ? (
                                    <span className="rounded bg-zinc-700 px-1 text-[8px] font-bold text-white leading-tight">
                                      修
                                    </span>
                                  ) : isOverdue ? (
                                    <span className="rounded bg-rose-600 px-1 text-[8px] font-bold text-white leading-tight">
                                      欠
                                    </span>
                                  ) : isExpired ? (
                                    <span className="rounded bg-rose-600 px-1 text-[8px] font-bold text-white leading-tight">
                                      过
                                    </span>
                                  ) : isExpiringSoon ? (
                                    <span className="rounded bg-amber-500 px-1 text-[8px] font-bold text-white leading-tight">
                                      期
                                    </span>
                                  ) : null}
                                  {isDuty ? (
                                    <PhoneCall className="h-3 w-3 text-violet-600" />
                                  ) : !isDamaged && !isOverdue && !isExpired && !isExpiringSoon ? (
                                    <span className="font-mono text-[9px] text-zinc-400">
                                      {String(col).padStart(2, '0')}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="font-mono text-[10px] text-zinc-700 truncate my-1">
                                {device.phone_number
                                  ? formatCompactPhone(device.phone_number)
                                  : '未填号'}
                              </div>

                              <div
                                className={cn(
                                  'flex items-center gap-1 rounded px-1 py-0.5 text-[9px] font-medium',
                                  device.wifi_ssid && device.wifi_is_available === 0
                                    ? 'bg-rose-100 text-rose-700'
                                    : device.wifi_ssid
                                      ? 'bg-zinc-100 text-zinc-700'
                                      : 'bg-zinc-100/70 text-zinc-400'
                                )}
                              >
                                {device.wifi_ssid && device.wifi_is_available !== 0 ? (
                                  <Wifi className="h-2.5 w-2.5 shrink-0" />
                                ) : (
                                  <WifiOff className="h-2.5 w-2.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {device.wifi_ssid || '未绑'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* DESKTOP (>= md) + MOBILE PANORAMA MODE: Exact 1:1 5x9 physical rack wall */}
            <div
              className={cn(
                'overflow-x-auto p-3 sm:p-5',
                mobileLayout === 'compact' ? 'hidden md:block' : 'block'
              )}
            >
              {mobileLayout === 'panorama' && (
                <p className="md:hidden text-[11px] text-muted-foreground mb-2">
                  ← 左右滑动查看完整 {rack.cols} 列机位，点击手机查看密码或换位 →
                </p>
              )}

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
                  <div className="sticky left-0 z-10 text-center text-[11px] font-medium text-zinc-400">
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
                      {/* Sticky Row label */}
                      <div className="sticky left-0 z-10 flex flex-col items-center justify-center rounded-lg bg-white/95 border border-zinc-200/80 px-1 py-2 text-center shadow-xs">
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
                        const isOverdue = Boolean(device.is_overdue);
                        const isDamaged = Boolean(device.is_damaged);
                        const renewal = getRenewalInfo(device.renewal_date);
                        const isExpired = renewal.state === 'expired';
                        const isExpiringSoon = renewal.state === 'soon';
                        const isDraggingSelf = draggingId === device.id;
                        const isSwapTarget = isDragOver && !isDraggingSelf;

                        let ribbonText = '';
                        let ribbonClass = '';
                        let ribbonIcon: 'wrench' | 'alert' | 'calendar' | 'phone' | null = null;

                        if (isDamaged) {
                          ribbonText = isDuty ? '今晚 · 损坏/维修' : '损坏 / 维修';
                          ribbonClass = 'bg-zinc-700';
                          ribbonIcon = 'wrench';
                        } else if (isOverdue) {
                          ribbonText = isDuty ? '今晚接听 · 欠费' : '欠费';
                          ribbonClass = 'bg-rose-600';
                          ribbonIcon = 'alert';
                        } else if (isExpired) {
                          ribbonText = isDuty ? `今晚 · ${renewal.shortLabel}` : renewal.shortLabel;
                          ribbonClass = 'bg-rose-600';
                          ribbonIcon = 'calendar';
                        } else if (isExpiringSoon) {
                          ribbonText = isDuty ? `今晚 · ${renewal.shortLabel}` : renewal.shortLabel;
                          ribbonClass = 'bg-amber-500';
                          ribbonIcon = 'calendar';
                        } else if (isDuty) {
                          ribbonText = '今晚接听';
                          ribbonClass = 'bg-violet-600';
                          ribbonIcon = 'phone';
                        }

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
                              isDamaged
                                ? 'border-dashed border-zinc-500 bg-zinc-100/85 hover:border-zinc-700'
                                : isOverdue || isExpired
                                  ? isDuty
                                    ? 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-200 hover:border-rose-600'
                                    : 'border-rose-500 bg-rose-50/45 ring-1 ring-rose-200 hover:border-rose-600'
                                  : isExpiringSoon
                                    ? 'border-amber-500 bg-amber-50/45 ring-1 ring-amber-200 hover:border-amber-600'
                                    : isDuty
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
                            title={`${device.device_code}${isDamaged ? ' [损坏/维修]' : ''}${isOverdue ? ' [欠费]' : ''}${isExpired || isExpiringSoon ? ` [${renewal.label}]` : ''}${isDuty ? ' [今晚接听]' : ''} · 点击查看详情，拖动可换位`}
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

                            {/* Phone top drag grip / Damaged / Overdue / Renewal / Tonight Duty ribbon */}
                            {ribbonText ? (
                              <div
                                className={cn(
                                  'mb-1 flex items-center justify-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-semibold text-white',
                                  ribbonClass
                                )}
                              >
                                {ribbonIcon === 'wrench' && (
                                  <Wrench className="h-2.5 w-2.5 shrink-0" />
                                )}
                                {ribbonIcon === 'alert' && (
                                  <AlertCircle className="h-2.5 w-2.5 shrink-0" />
                                )}
                                {ribbonIcon === 'calendar' && (
                                  <CalendarClock className="h-2.5 w-2.5 shrink-0" />
                                )}
                                {ribbonIcon === 'phone' && (
                                  <PhoneCall className="h-2.5 w-2.5 shrink-0" />
                                )}
                                <span className="truncate">{ribbonText}</span>
                              </div>
                            ) : (
                              <div className="mx-auto mb-1 flex items-center justify-center">
                                <GripHorizontal className="h-3 w-4 text-zinc-300 group-hover:text-zinc-500 transition-colors" />
                              </div>
                            )}

                            {/* Header: Device Code + Note indicator */}
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-xs font-bold tracking-tight text-zinc-900 truncate">
                                {device.device_code}
                              </span>
                              {device.notes && (
                                <span
                                  className="inline-flex items-center text-amber-500 shrink-0"
                                  title={`备注：${device.notes}`}
                                >
                                  <StickyNote className="h-3 w-3" />
                                </span>
                              )}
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
                                device.wifi_ssid && device.wifi_is_available === 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : device.wifi_ssid
                                    ? 'bg-zinc-100 text-zinc-700 group-hover:bg-zinc-900 group-hover:text-white transition-colors'
                                    : 'bg-zinc-100/70 text-zinc-400'
                              )}
                              title={
                                device.wifi_ssid && device.wifi_is_available === 0
                                  ? `Wi-Fi「${device.wifi_ssid}」当前不可用，请切换`
                                  : undefined
                              }
                            >
                              {device.wifi_ssid && device.wifi_is_available !== 0 ? (
                                <Wifi className="h-3 w-3 shrink-0" />
                              ) : (
                                <WifiOff className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">
                                {device.wifi_ssid
                                  ? device.wifi_is_available === 0
                                    ? `${device.wifi_ssid} (不可用)`
                                    : device.wifi_ssid
                                  : '未绑定'}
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
              <div className="border-t border-zinc-200 bg-white/80 px-3 py-3 sm:px-5">
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  未放上机架的设备（{unplaced.length} 台，可直接拖入上方空位）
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
                        'inline-flex items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-xs hover:border-zinc-900 select-none cursor-grab active:cursor-grabbing',
                        hasActiveFilters && !matchedDeviceIds.has(d.id) && 'opacity-30',
                        draggingId === d.id && 'opacity-40 border-dashed'
                      )}
                    >
                      <Smartphone className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-mono font-semibold">{d.device_code}</span>
                      <span className="font-mono text-muted-foreground">
                        {d.phone_number || '未填号'}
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
