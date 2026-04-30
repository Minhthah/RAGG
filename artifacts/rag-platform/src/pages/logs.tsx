import { useState } from "react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { 
  useListLogs,
  getListLogsQueryKey 
} from "@workspace/api-client-react";
import { Terminal, Filter } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";

export default function Logs() {
  const [levelFilter, setLevelFilter] = useState<string>("all");
  
  // Custom fetch implementation for logs since Orval generator signature implies
  // a custom query format, we use the generated hook but handle params via query key
  // or params if the generated hook supports it.
  // We'll fetch all and filter client-side for simplicity if the API doesn't fully support it,
  // but let's try to pass query options if possible.
  
  // Assuming the hook takes options object
  const { data: logs, isLoading } = useListLogs({
    query: { 
      queryKey: getListLogsQueryKey(),
      // refetch interval for live log feeling even without WS
      refetchInterval: 10000 
    }
  });

  const filteredLogs = logs?.filter(log => 
    levelFilter === "all" ? true : log.level.toLowerCase() === levelFilter.toLowerCase()
  ) || [];

  const getLevelBadge = (level: string) => {
    const l = level.toLowerCase();
    switch(l) {
      case 'error':
        return <Badge variant="destructive" className="font-mono uppercase text-[10px]">ERROR</Badge>;
      case 'warn':
        return <Badge variant="outline" className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 font-mono uppercase text-[10px]">WARN</Badge>;
      case 'info':
        return <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-500/20 font-mono uppercase text-[10px]">INFO</Badge>;
      default:
        return <Badge variant="secondary" className="font-mono uppercase text-[10px]">{level}</Badge>;
    }
  };

  return (
    <div className="space-y-6 h-[calc(100vh-6rem)] md:h-[calc(100vh-4rem)] flex flex-col">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Nhật ký hệ thống</h2>
        <p className="text-muted-foreground">Theo dõi hoạt động, lỗi và cảnh báo bảo mật.</p>
      </div>

      <Card className="flex-1 flex flex-col overflow-hidden border-border/50">
        <CardHeader className="py-4 border-b bg-muted/20 flex flex-row items-center justify-between space-y-0 sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Logs / Stream</CardTitle>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Filter className="h-4 w-4" />
              <span>Mức độ:</span>
            </div>
            <Tabs defaultValue="all" value={levelFilter} onValueChange={setLevelFilter}>
              <TabsList className="h-8">
                <TabsTrigger value="all" className="text-xs">Tất cả</TabsTrigger>
                <TabsTrigger value="info" className="text-xs text-blue-600 data-[state=active]:text-blue-700">Info</TabsTrigger>
                <TabsTrigger value="warn" className="text-xs text-yellow-600 data-[state=active]:text-yellow-700">Warn</TabsTrigger>
                <TabsTrigger value="error" className="text-xs text-destructive data-[state=active]:text-destructive">Error</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        
        <CardContent className="p-0 flex-1 overflow-hidden relative bg-black/5 dark:bg-black/20">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                <Skeleton key={i} className="h-8 w-full rounded-sm opacity-50" />
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
              &gt; Không có bản ghi nào khớp với bộ lọc...
            </div>
          ) : (
            <ScrollArea className="h-full">
              <div className="min-w-max">
                <Table className="border-collapse">
                  <TableHeader className="bg-background/80 backdrop-blur-sm sticky top-0 z-20 border-b shadow-sm">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[180px] font-mono text-xs">Thời gian</TableHead>
                      <TableHead className="w-[100px] font-mono text-xs">Mức độ</TableHead>
                      <TableHead className="w-[150px] font-mono text-xs">Nguồn</TableHead>
                      <TableHead className="w-[150px] font-mono text-xs">Người dùng</TableHead>
                      <TableHead className="font-mono text-xs">Nội dung</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="font-mono text-xs">
                    {filteredLogs.map((log) => (
                      <TableRow 
                        key={log.id} 
                        className={`
                          border-b-0 hover:bg-muted/50 transition-colors
                          ${log.level.toLowerCase() === 'error' ? 'bg-destructive/5 hover:bg-destructive/10' : ''}
                          ${log.level.toLowerCase() === 'warn' ? 'bg-yellow-500/5 hover:bg-yellow-500/10' : ''}
                        `}
                      >
                        <TableCell className="py-2 text-muted-foreground whitespace-nowrap">
                          {format(new Date(log.createdAt), "dd/MM/yy HH:mm:ss.SSS", { locale: vi })}
                        </TableCell>
                        <TableCell className="py-2">{getLevelBadge(log.level)}</TableCell>
                        <TableCell className="py-2 text-muted-foreground whitespace-nowrap">{log.source || '-'}</TableCell>
                        <TableCell className="py-2 text-muted-foreground whitespace-nowrap">{log.actor || '-'}</TableCell>
                        <TableCell className={`py-2 font-medium ${log.level.toLowerCase() === 'error' ? 'text-destructive' : ''}`}>
                          {log.message}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}