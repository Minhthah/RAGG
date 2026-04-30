import { useState, useRef } from "react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { 
  useListDocuments, 
  useUploadDocument, 
  useDeleteDocument,
  getListDocumentsQueryKey,
  Document
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  UploadCloud,
  Trash2,
  File as FileIcon,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Eye,
  ScanSearch,
} from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DocumentDetailDialog } from "@/components/document-detail-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";

export default function Upload() {
  const queryClient = useQueryClient();
  const [isDragging, setIsDragging] = useState(false);
  const [docToDelete, setDocToDelete] = useState<number | null>(null);
  const [docToView, setDocToView] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: documents, isLoading } = useListDocuments({
    query: { queryKey: getListDocumentsQueryKey() }
  });

  const uploadMutation = useUploadDocument({
    mutation: {
      onSuccess: (doc) => {
        if (doc.status === "blocked" || doc.scanVerdict === "dangerous") {
          toast.error(
            `Tài liệu "${doc.filename}" đã bị chặn do phát hiện mối đe doạ.`,
          );
        } else if (doc.scanVerdict === "warning") {
          toast.warning(
            `Tài liệu "${doc.filename}" được nạp nhưng có cảnh báo bảo mật.`,
          );
        } else {
          toast.success("Tải lên tài liệu thành công.");
        }
        queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() });
      },
      onError: (error) => {
        toast.error(`Lỗi tải lên: ${error.message || "Tài liệu không hợp lệ hoặc quá lớn"}`);
      }
    }
  });

  const deleteMutation = useDeleteDocument({
    mutation: {
      onSuccess: () => {
        toast.success("Đã xóa tài liệu thành công");
        queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() });
        setDocToDelete(null);
      },
      onError: (error) => {
        toast.error("Không thể xóa tài liệu");
        setDocToDelete(null);
      }
    }
  });

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const processFile = (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Kích thước tệp vượt quá 10MB");
      return;
    }
    
    if (!file.type.includes('pdf') && !file.name.endsWith('.txt')) {
      toast.error("Chỉ hỗ trợ định dạng PDF và TXT");
      return;
    }

    uploadMutation.mutate({ data: { file } });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
      // Reset input so the same file can be selected again if needed
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'ready':
        return <Badge variant="outline" className="bg-green-500/10 text-green-600 border-green-500/20 gap-1"><CheckCircle2 size={12} /> Sẵn sàng</Badge>;
      case 'processing':
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1"><Loader2 size={12} className="animate-spin" /> Đang xử lý</Badge>;
      case 'scanning':
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1"><ScanSearch size={12} className="animate-pulse" /> Đang quét</Badge>;
      case 'blocked':
        return <Badge variant="destructive" className="gap-1"><ShieldX size={12} /> Bị chặn</Badge>;
      case 'error':
        return <Badge variant="destructive" className="gap-1"><AlertCircle size={12} /> Lỗi</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getVerdictBadge = (verdict: string | null | undefined) => {
    if (!verdict) {
      return <span className="text-xs text-muted-foreground">—</span>;
    }
    if (verdict === "clean") {
      return <Badge variant="outline" className="gap-1 bg-green-500/10 text-green-600 border-green-500/20"><ShieldCheck size={12} /> An toàn</Badge>;
    }
    if (verdict === "warning") {
      return <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600 border-amber-500/20"><ShieldAlert size={12} /> Cảnh báo</Badge>;
    }
    if (verdict === "dangerous") {
      return <Badge variant="outline" className="gap-1 bg-red-500/10 text-red-600 border-red-500/20"><ShieldX size={12} /> Nguy hiểm</Badge>;
    }
    return <Badge variant="secondary">{verdict}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Tài liệu nội bộ</h2>
        <p className="text-muted-foreground">Quản lý cơ sở tri thức cho trợ lý AI.</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div 
            className={`border-2 border-dashed rounded-lg p-10 flex flex-col items-center justify-center text-center transition-colors
              ${isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/20 hover:border-primary/50 hover:bg-muted/50'}
              ${uploadMutation.isPending ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}
            `}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={handleFileSelect}
            />
            
            {uploadMutation.isPending ? (
              <>
                <Loader2 className="h-10 w-10 text-primary animate-spin mb-4" />
                <h3 className="text-lg font-semibold mb-1">Đang tải lên...</h3>
                <p className="text-sm text-muted-foreground">Vui lòng chờ trong giây lát</p>
              </>
            ) : (
              <>
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                  <UploadCloud className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-1">Nhấp hoặc kéo thả tệp vào đây</h3>
                <p className="text-sm text-muted-foreground mb-4">Hỗ trợ PDF, TXT (Tối đa 10MB)</p>
                <Button variant="secondary" onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}>
                  Chọn tệp tải lên
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Danh sách tài liệu</CardTitle>
          <CardDescription>Tất cả tài liệu đã được tải lên và lập chỉ mục.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tên tệp</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Quét bảo mật</TableHead>
                    <TableHead>Dung lượng</TableHead>
                    <TableHead className="text-right">Phân đoạn</TableHead>
                    <TableHead>Ngày tải lên</TableHead>
                    <TableHead className="w-[110px] text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                        Chưa có tài liệu nào. Hãy tải lên tài liệu đầu tiên của bạn.
                      </TableCell>
                    </TableRow>
                  ) : (
                    documents?.map((doc) => (
                      <TableRow
                        key={doc.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => setDocToView(doc.id)}
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {doc.mimeType?.includes('pdf') ? 
                              <FileIcon className="h-4 w-4 text-red-500" /> : 
                              <FileText className="h-4 w-4 text-blue-500" />
                            }
                            <span className="truncate max-w-[200px] md:max-w-[300px]" title={doc.filename}>
                              {doc.filename}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(doc.status)}</TableCell>
                        <TableCell>{getVerdictBadge(doc.scanVerdict)}</TableCell>
                        <TableCell className="text-muted-foreground">{formatBytes(doc.sizeBytes)}</TableCell>
                        <TableCell className="text-right">{doc.chunkCount}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {format(new Date(doc.createdAt), "dd/MM/yyyy HH:mm", { locale: vi })}
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Xem chi tiết"
                            onClick={() => setDocToView(doc.id)}
                          >
                            <Eye size={16} />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                            title="Xoá"
                            onClick={() => setDocToDelete(doc.id)}
                          >
                            <Trash2 size={16} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={docToDelete !== null} onOpenChange={(open) => !open && setDocToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa tài liệu</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này sẽ xóa vĩnh viễn tài liệu và tất cả các phân đoạn đã được lập chỉ mục.
              Trợ lý AI sẽ không thể truy xuất thông tin từ tài liệu này nữa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction 
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => docToDelete && deleteMutation.mutate({ id: docToDelete })}
            >
              {deleteMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Xóa tài liệu
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DocumentDetailDialog
        documentId={docToView}
        onClose={() => setDocToView(null)}
      />
    </div>
  );
}