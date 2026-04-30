import { format } from "date-fns";
import { vi } from "date-fns/locale";
import {
  useGetDocumentDetail,
  getGetDocumentDetailQueryKey,
  type ScanReport,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  FileText,
  AlertTriangle,
  EyeOff,
  Hash,
  FileWarning,
  Link as LinkIcon,
  Loader2,
} from "lucide-react";

interface Props {
  documentId: number | null;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function VerdictBadge({ verdict }: { verdict: string | null | undefined }) {
  if (verdict === "clean") {
    return (
      <Badge className="gap-1 bg-green-500/15 text-green-700 dark:text-green-400 border border-green-500/20 hover:bg-green-500/20">
        <ShieldCheck size={12} /> An toàn
      </Badge>
    );
  }
  if (verdict === "warning") {
    return (
      <Badge className="gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20">
        <ShieldAlert size={12} /> Cảnh báo
      </Badge>
    );
  }
  if (verdict === "dangerous" || verdict === "blocked") {
    return (
      <Badge className="gap-1 bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/20 hover:bg-red-500/20">
        <ShieldX size={12} /> Nguy hiểm
      </Badge>
    );
  }
  return <Badge variant="secondary">Chưa quét</Badge>;
}

function SeverityBadge({ severity }: { severity: "low" | "medium" | "high" }) {
  const cls =
    severity === "high"
      ? "bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/20"
      : severity === "medium"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20"
        : "bg-muted text-muted-foreground border";
  const label =
    severity === "high" ? "Cao" : severity === "medium" ? "Trung bình" : "Thấp";
  return <Badge className={cls}>{label}</Badge>;
}

function ScanReportPanel({ report }: { report: ScanReport }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Số trang</div>
          <div className="text-xl font-semibold">{report.stats.pages}</div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Số từ</div>
          <div className="text-xl font-semibold">
            {report.stats.words.toLocaleString("vi-VN")}
          </div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Số dòng</div>
          <div className="text-xl font-semibold">
            {report.stats.lines.toLocaleString("vi-VN")}
          </div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="text-xs text-muted-foreground">Số ký tự</div>
          <div className="text-xl font-semibold">
            {report.stats.chars.toLocaleString("vi-VN")}
          </div>
        </div>
      </div>

      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <FileWarning size={16} /> Kiểm tra chữ ký tệp
          </div>
          {report.signatureValid ? (
            <Badge className="bg-green-500/15 text-green-700 dark:text-green-400 border border-green-500/20">
              Hợp lệ
            </Badge>
          ) : (
            <Badge className="bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/20">
              Không khớp
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Kiểu phát hiện theo magic bytes:{" "}
          <span className="font-mono">{report.detectedType}</span>
        </p>
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2 text-sm font-medium">
          <AlertTriangle size={16} /> Mối đe doạ phát hiện ({report.threats.length})
        </div>
        {report.threats.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
            Không phát hiện mối đe doạ nào trong nội dung.
          </div>
        ) : (
          <ul className="space-y-2">
            {report.threats.map((t, i) => (
              <li
                key={`${t.code}-${i}`}
                className="rounded-lg border p-3 flex items-start gap-3"
              >
                <SeverityBadge severity={t.severity} />
                <div className="min-w-0">
                  <div className="text-sm font-medium font-mono">{t.code}</div>
                  <div className="text-sm text-muted-foreground">{t.message}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2 text-sm font-medium">
          <EyeOff size={16} /> Thông tin nhạy cảm (PII) ({report.pii.length} loại)
        </div>
        {report.pii.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
            Không phát hiện thông tin nhạy cảm.
          </div>
        ) : (
          <ul className="space-y-2">
            {report.pii.map((p, i) => (
              <li key={`${p.type}-${i}`} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium">{p.type}</div>
                  <Badge variant="secondary">{p.count} kết quả</Badge>
                </div>
                {p.samples.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.samples.map((s, j) => (
                      <code
                        key={j}
                        className="text-xs bg-muted px-2 py-0.5 rounded font-mono"
                      >
                        {s}
                      </code>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2 text-sm font-medium">
          <LinkIcon size={16} /> Liên kết phát hiện ({report.urls.length})
        </div>
        {report.urls.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
            Không có liên kết nào trong tài liệu.
          </div>
        ) : (
          <ScrollArea className="h-40 rounded-lg border p-3">
            <ul className="space-y-1 text-sm">
              {report.urls.map((u, i) => (
                <li key={i} className="font-mono text-xs break-all">
                  {u}
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Quét lúc:{" "}
        {format(new Date(report.scannedAt), "dd/MM/yyyy HH:mm:ss", { locale: vi })}
      </p>
    </div>
  );
}

export function DocumentDetailDialog({ documentId, onClose }: Props) {
  const open = documentId !== null;
  const { data, isLoading } = useGetDocumentDetail(documentId ?? 0, {
    query: {
      queryKey: getGetDocumentDetailQueryKey(documentId ?? 0),
      enabled: open,
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 truncate pr-8">
            <FileText size={18} />
            <span className="truncate">{data?.filename ?? "Chi tiết tài liệu"}</span>
            {data?.scanVerdict ? (
              <VerdictBadge verdict={data.scanVerdict} />
            ) : null}
          </DialogTitle>
          <DialogDescription>
            Báo cáo quét bảo mật, thống kê và nội dung trích xuất.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="flex-1 flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Tabs defaultValue="scan" className="flex-1 flex flex-col overflow-hidden">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="scan">Báo cáo quét</TabsTrigger>
              <TabsTrigger value="summary">Tóm tắt &amp; metadata</TabsTrigger>
              <TabsTrigger value="content">Nội dung trích xuất</TabsTrigger>
            </TabsList>

            <TabsContent value="scan" className="flex-1 overflow-hidden mt-4">
              <ScrollArea className="h-[60vh] pr-4">
                {data.scanReport ? (
                  <ScanReportPanel report={data.scanReport} />
                ) : (
                  <div className="text-sm text-muted-foreground p-4">
                    Tài liệu này chưa có báo cáo quét. Có thể đã được tải lên trước
                    khi tính năng quét được kích hoạt.
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="summary" className="flex-1 overflow-hidden mt-4">
              <ScrollArea className="h-[60vh] pr-4">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">Định dạng</div>
                      <div className="text-sm font-medium font-mono">
                        {data.mimeType}
                      </div>
                    </div>
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">Dung lượng</div>
                      <div className="text-sm font-medium">
                        {formatBytes(data.sizeBytes)}
                      </div>
                    </div>
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">Số phân đoạn</div>
                      <div className="text-sm font-medium">{data.chunkCount}</div>
                    </div>
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">Người tải</div>
                      <div className="text-sm font-medium">
                        {data.uploadedBy ?? "—"}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border p-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                      <Hash size={12} /> SHA-256
                    </div>
                    <div className="text-xs font-mono break-all">
                      {data.sha256 ?? "—"}
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <div className="text-sm font-medium mb-2">Tóm tắt do AI tạo</div>
                    {data.summary ? (
                      <div className="rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                        {data.summary}
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground">
                        Chưa có tóm tắt cho tài liệu này.
                      </div>
                    )}
                  </div>
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="content" className="flex-1 overflow-hidden mt-4">
              <ScrollArea className="h-[60vh] rounded-lg border p-4 bg-muted/20">
                {data.extractedText ? (
                  <pre className="text-xs whitespace-pre-wrap font-mono leading-relaxed">
                    {data.extractedText}
                    {data.extractedTextTruncated ? (
                      <span className="block mt-4 text-muted-foreground italic">
                        … (đã rút gọn — phần còn lại được lưu trong các phân đoạn để
                        phục vụ truy vấn AI)
                      </span>
                    ) : null}
                  </pre>
                ) : (
                  <div className="text-sm text-muted-foreground">
                    Không có nội dung trích xuất.
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
