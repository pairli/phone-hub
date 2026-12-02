import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDriveUpload,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ImportPreviewResult } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export type ImportExportTab = 'spreadsheet' | 'backup';

interface ImportExportDialogProps {
  open: boolean;
  initialTab?: ImportExportTab;
  isAdmin: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function ImportExportDialog({
  open,
  initialTab = 'spreadsheet',
  isAdmin,
  onClose,
  onImported,
}: ImportExportDialogProps) {
  const [activeTab, setActiveTab] = useState<ImportExportTab>(initialTab);

  // Spreadsheet import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);

  // DB restore state
  const dbInputRef = useRef<HTMLInputElement>(null);
  const [selectedDbFile, setSelectedDbFile] = useState<File | null>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(isAdmin ? initialTab : 'spreadsheet');
    }
  }, [open, initialTab, isAdmin]);

  function reset() {
    setSelectedFile(null);
    setPreview(null);
    setSelectedDbFile(null);
    setConfirmRestoreOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (dbInputRef.current) dbInputRef.current.value = '';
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
      setSelectedFile(null);
      setPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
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

  function handleDbFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedDbFile(file);
  }

  async function handleConfirmRestore() {
    if (!selectedDbFile) return;
    setRestoring(true);
    try {
      const res = await api.backup.restore(selectedDbFile);
      toast.success(
        `恢复成功：${res.racksCount} 个机架、${res.devicesCount} 台设备、${res.wifiCount} 个 Wi-Fi（恢复前快照已留存于 ${res.safetyBackup}）`
      );
      await onImported();
      reset();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '恢复失败');
    } finally {
      setRestoring(false);
      setConfirmRestoreOpen(false);
    }
  }

  function renderSpreadsheetSection() {
    return (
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
                  <h4 className="text-sm font-medium">批量导入设备</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    按设备编号新增或覆盖更新，缺失的 Wi-Fi 会自动创建。
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" asChild>
                    <a href={api.devices.exportUrl('xlsx', true)} download>
                      Excel 模板
                    </a>
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <a href={api.devices.exportUrl('csv', true)} download>
                      CSV 模板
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
                  支持列：设备编号、手机号、锁屏密码、运营商、套餐、余额、到期/续费日期、机架分组、架位、Wi-Fi SSID、Wi-Fi 密码、机型、备注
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
                  正在解析文件...
                </p>
              )}

              {preview && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="secondary">共 {preview.total} 行</Badge>
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      有效 {preview.validCount} 行
                    </Badge>
                    {preview.invalidCount > 0 && (
                      <Badge variant="danger">
                        <AlertCircle className="h-3 w-3" />
                        跳过 {preview.invalidCount} 行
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
                          <TableHead>Wi-Fi</TableHead>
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
    );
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
            {activeTab === 'backup' && isAdmin ? (
              <>
                <Database className="h-5 w-5" />
                数据库备份与恢复
              </>
            ) : (
              <>
                <FileSpreadsheet className="h-5 w-5" />
                导入与导出
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {activeTab === 'backup' && isAdmin
              ? '一键下载完整 SQLite (.db) 快照，或上传备份文件完整恢复所有机架、设备、备注与 Wi-Fi。'
              : '支持导出 Excel / CSV 表格，管理员可批量导入设备。'}
          </DialogDescription>
        </DialogHeader>

        {isAdmin ? (
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as ImportExportTab)}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="spreadsheet">
                <FileSpreadsheet className="h-4 w-4" />
                Excel / CSV 表格
              </TabsTrigger>
              <TabsTrigger value="backup">
                <Database className="h-4 w-4" />
                数据库备份 (.db)
              </TabsTrigger>
            </TabsList>

            <TabsContent value="spreadsheet" className="mt-4">
              {renderSpreadsheetSection()}
            </TabsContent>

            <TabsContent value="backup" className="mt-4 space-y-5">
              {/* Download Full DB Backup */}
              <div className="rounded-xl border bg-muted/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold">下载完整数据库快照</h4>
                  <p className="text-xs text-muted-foreground">
                    包含全部机架、设备、手机号、备注、今晚接听及 Wi-Fi 密码库，可直接用于迁移或灾难恢复。
                  </p>
                </div>
                <Button asChild className="shrink-0">
                  <a href={api.backup.downloadUrl()} download>
                    <Download className="h-4 w-4" />
                    下载 .db 备份
                  </a>
                </Button>
              </div>

              <Separator />

              {/* Upload & Restore DB */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold">上传备份文件恢复</h4>
                  <p className="text-xs text-muted-foreground">
                    上传之前下载的 <code className="font-mono">.db</code> 文件即可完整还原；覆盖前系统会自动在服务器保存一份当前快照。
                  </p>
                </div>

                <div
                  onClick={() => dbInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/20 p-6 text-center hover:bg-muted/40 transition-colors cursor-pointer"
                >
                  <HardDriveUpload className="h-7 w-7 text-muted-foreground mb-2" />
                  <p className="text-sm font-medium">
                    {selectedDbFile
                      ? `${selectedDbFile.name} (${(selectedDbFile.size / 1024).toFixed(1)} KB)`
                      : '点击选择 .db 数据库备份文件'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    上传后会先校验 SQLite 文件完整性，校验通过才执行恢复
                  </p>
                  <input
                    ref={dbInputRef}
                    type="file"
                    accept=".db,.sqlite,.sqlite3"
                    onChange={handleDbFileChange}
                    className="hidden"
                  />
                </div>

                {selectedDbFile && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      恢复操作会用 <strong>{selectedDbFile.name}</strong> 替换当前所有数据，请确认文件来源无误。
                    </span>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        ) : (
          renderSpreadsheetSection()
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
          {isAdmin &&
            activeTab === 'spreadsheet' &&
            preview &&
            preview.validCount > 0 && (
              <Button onClick={handleCommitImport} disabled={importing}>
                {importing ? '导入中...' : `确认导入 ${preview.validCount} 条设备`}
              </Button>
            )}
          {isAdmin && activeTab === 'backup' && selectedDbFile && (
            <Button
              variant="destructive"
              disabled={restoring}
              onClick={() => setConfirmRestoreOpen(true)}
            >
              <HardDriveUpload className="h-4 w-4" />
              {restoring ? '恢复中...' : '确认覆盖恢复'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={confirmRestoreOpen} onOpenChange={setConfirmRestoreOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认恢复数据库？</AlertDialogTitle>
            <AlertDialogDescription>
              即将用「{selectedDbFile?.name}」覆盖当前全部机架、设备和 Wi-Fi 数据。系统会在覆盖前自动在服务器 <code className="font-mono">data/</code> 目录留存一份恢复前快照。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoring}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={restoring}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRestore();
              }}
            >
              {restoring ? '正在恢复...' : '确认覆盖恢复'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
