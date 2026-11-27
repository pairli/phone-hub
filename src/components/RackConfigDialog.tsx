import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { RackConfig } from '@/types';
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

interface RackConfigDialogProps {
  open: boolean;
  editing: RackConfig | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RackConfigDialog({
  open,
  editing,
  onClose,
  onSaved,
}: RackConfigDialogProps) {
  const [name, setName] = useState('');
  const [rows, setRows] = useState('5');
  const [cols, setCols] = useState('9');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setRows(String(editing.rows));
      setCols(String(editing.cols));
      setNotes(editing.notes);
    } else {
      setName('');
      setRows('5');
      setCols('9');
      setNotes('');
    }
  }, [open, editing]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('请填写机架名称');
      return;
    }
    const r = Math.min(20, Math.max(1, Number(rows) || 5));
    const c = Math.min(24, Math.max(1, Number(cols) || 9));

    setSaving(true);
    try {
      const payload = { name: name.trim(), rows: r, cols: c, notes: notes.trim() };
      if (editing) {
        await api.racks.update(editing.id, payload);
        toast.success(`已更新机架「${payload.name}」(${r}排 × ${c}列)`);
      } else {
        await api.racks.create(payload);
        toast.success(`已新增机架「${payload.name}」(${r}排 × ${c}列)`);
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑机架规格' : '新增手机机架'}</DialogTitle>
          <DialogDescription>
            按实物手机架设置排数与每排列数（例如 5 排 × 9 列），看板将 1:1 网格还原。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rack_cfg_name">
              机架名称 <span className="text-destructive">*</span>
            </Label>
            <Input
              id="rack_cfg_name"
              placeholder="例如：1号手机架 / 靠窗A架"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="rack_cfg_rows">排数（层数）</Label>
              <Input
                id="rack_cfg_rows"
                type="number"
                min={1}
                max={20}
                value={rows}
                onChange={(e) => setRows(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rack_cfg_cols">每排列数（槽位）</Label>
              <Input
                id="rack_cfg_cols"
                type="number"
                min={1}
                max={24}
                value={cols}
                onChange={(e) => setCols(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rack_cfg_notes">备注</Label>
            <Textarea
              id="rack_cfg_notes"
              placeholder="例如：位置说明、供电排插编号等"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中...' : '保存机架'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
