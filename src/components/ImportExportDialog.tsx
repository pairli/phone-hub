import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ImportPreviewResult } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface ImportExportDialogProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function ImportExportDialog({
  open,
  isAdmin,
  onClose,
  onImported,
}: ImportExportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);

  function reset() {
    setSelectedFile(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setLoadingPreview(true);
    try {
      const res = await api.devices.previewImport(file);
      setPreview(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '解析文件失败');
      reset();
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommitImport() {
    if (!selectedFile) return;
    setImporting(true);
    try {
      const res = await api.devices.commitImport(selectedFile);
      toast.success(
        `导入完成：新增 ${res.createdCount} 台、更新 ${res.updatedCount} 台` +
          (res.wifiCreatedCount > 0 ? `，自动新建 ${res.wifiCreatedCount} 个 Wi-Fi` : '')
      );
      await onImported();
      reset();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入失败');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" />
            批量导入与导出
          </DialogTitle>
          <DialogDescription>
            支持 Excel (.xlsx) 和 CSV (.csv) 格式。导出文件包含设备编号、手机号与对应 Wi-Fi 信息，请妥善保管。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Export section */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-medium">导出当前设备列表</h4>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <a href={api.devices.exportUrl('xlsx')} download>
                  <Download className="h-4 w-4" />
                  导出 Excel (.xlsx)
                </a>
              </Button>
              <Button variant="outline" asChild>
                <a href={api.devices.exportUrl('csv')} download>
                  <Download className="h-4 w-4" />
                  导出 CSV (.csv)
                </a>
              </Button>
            </div>
          </div>

          {isAdmin && (
            <>
              <Separator />
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-medium">批量导入设备（按设备编号新增/覆盖更新）</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      若表格中填了新 Wi-Fi SSID，系统将自动加入 Wi-Fi 列表并关联。
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" asChild>
                      <a href={api.devices.exportUrl('xlsx', true)} download>
                        下载 Excel 模板
                      </a>
                    </Button>
                    <Button size="sm" variant="ghost" asChild>
                      <a href={api.devices.exportUrl('csv', true)} download>
                        下载 CSV 模板
                      </a>
                    </Button>
                  </div>
                </div>

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/20 p-6 text-center hover:bg-muted/40 transition-colors cursor-pointer"
                >
                  <Upload className="h-7 w-7 text-muted-foreground mb-2" />
                  <p className="text-sm font-medium">
                    {selectedFile ? selectedFile.name : '点击选择 .xlsx 或 .csv 文件'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    表头支持：设备编号、手机号、机架分组、架位、Wi-Fi SSID、Wi-Fi 密码、机型、状态、备注
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>

                {loadingPreview && (
                  <p className="text-sm text-muted-foreground text-center py-2">
                    正在解析文件内容...
                  </p>
                )}

                {preview && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="secondary">共解析 {preview.total} 行</Badge>
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        有效 {preview.validCount} 行
                      </Badge>
                      {preview.invalidCount > 0 && (
                        <Badge variant="danger">
                          <AlertCircle className="h-3 w-3" />
                          异常跳过 {preview.invalidCount} 行
                        </Badge>
                      )}
                    </div>

                    <div className="max-h-56 overflow-y-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>行号</TableHead>
                            <TableHead>设备编号</TableHead>
                            <TableHead>手机号</TableHead>
                            <TableHead>机架 / 架位</TableHead>
                            <TableHead>Wi-Fi SSID</TableHead>
                            <TableHead>校验</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {preview.rows.map((r) => (
                            <TableRow key={r.rowNumber}>
                              <TableCell className="text-xs text-muted-foreground">
                                #{r.rowNumber}
                              </TableCell>
                              <TableCell className="font-mono text-xs font-medium">
                                {r.device_code || '-'}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {r.phone_number || '-'}
                              </TableCell>
                              <TableCell className="text-xs">
                                {r.rack_name}
                                {r.shelf_slot ? ` · ${r.shelf_slot}` : ''}
                              </TableCell>
                              <TableCell className="text-xs">{r.wifi_ssid || '-'}</TableCell>
                              <TableCell className="text-xs">
                                {r.error ? (
                                  <span className="text-destructive">{r.error}</span>
                                ) : (
                                  <span className="text-emerald-600">就绪</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
          {isAdmin && preview && preview.validCount > 0 && (
            <Button onClick={handleCommitImport} disabled={importing}>
              {importing ? '导入中...' : `确认导入 ${preview.validCount} 条设备`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
