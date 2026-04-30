import { 
  useGetDashboardStats, 
  useGetRecentActivity, 
  useGetQueryLatency,
  getGetDashboardStatsQueryKey,
  getGetRecentActivityQueryKey,
  getGetQueryLatencyQueryKey
} from "@workspace/api-client-react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Database, MessageSquare, ShieldAlert, Activity } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey() }
  });

  const { data: activity, isLoading: activityLoading } = useGetRecentActivity({
    query: { queryKey: getGetRecentActivityQueryKey() }
  });

  const { data: latency, isLoading: latencyLoading } = useGetQueryLatency({
    query: { queryKey: getGetQueryLatencyQueryKey() }
  });

  const formattedLatency = latency?.map(point => ({
    ...point,
    formattedTime: format(new Date(point.bucket), 'HH:mm', { locale: vi })
  })) || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Bảng điều khiển</h2>
        <p className="text-muted-foreground">Tổng quan trạng thái hệ thống và hoạt động gần đây.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng tài liệu</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="text-2xl font-bold">{stats?.documentCount || 0}</div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Phân đoạn đã lập chỉ mục</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="text-2xl font-bold">{stats?.chunkCount || 0}</div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tin nhắn hôm nay</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="text-2xl font-bold">{stats?.chatCount || 0}</div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-destructive">Cảnh báo hôm nay</CardTitle>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <div className="text-2xl font-bold text-destructive">{stats?.alertCount || 0}</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Độ trễ truy vấn (24h qua)</CardTitle>
            <CardDescription>Thời gian phản hồi trung bình của trợ lý AI</CardDescription>
          </CardHeader>
          <CardContent className="pl-0">
            {latencyLoading ? (
              <div className="h-[300px] w-full flex items-center justify-center">
                <Skeleton className="h-full w-full ml-6" />
              </div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={formattedLatency} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="formattedTime" 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12} 
                      tickLine={false} 
                      axisLine={false} 
                    />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12} 
                      tickLine={false} 
                      axisLine={false} 
                      tickFormatter={(value) => `${value}ms`}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'hsl(var(--popover))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                      formatter={(value: number) => [`${Math.round(value)}ms`, 'Độ trễ']}
                      labelFormatter={(label) => `Thời gian: ${label}`}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="avgMs" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2} 
                      dot={false} 
                      activeDot={{ r: 6, fill: "hsl(var(--primary))" }} 
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Hoạt động gần đây</CardTitle>
            <CardDescription>Nhật ký sự kiện hệ thống theo thời gian thực</CardDescription>
          </CardHeader>
          <CardContent>
            {activityLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-start gap-4">
                    <Skeleton className="h-2 w-2 mt-2 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activity && activity.length > 0 ? (
              <div className="space-y-6">
                {activity.map((event, index) => (
                  <div key={event.id} className="relative pl-6">
                    {/* Line connecting items */}
                    {index !== activity.length - 1 && (
                      <div className="absolute left-[9px] top-6 bottom-[-24px] w-[2px] bg-muted" />
                    )}
                    
                    {/* Dot indicator based on event type */}
                    <div className={`absolute left-0 top-1.5 h-5 w-5 rounded-full border-4 border-background flex items-center justify-center
                      ${event.type === 'alert' ? 'bg-destructive' : 
                        event.type === 'upload' ? 'bg-primary' : 
                        event.type === 'chat' ? 'bg-chart-2' : 'bg-muted-foreground'}`} 
                    />
                    
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{event.message}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(event.createdAt), "dd/MM/yyyy HH:mm:ss", { locale: vi })}
                        {event.actor && ` • ${event.actor}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                <Activity className="h-8 w-8 mb-2 opacity-20" />
                <p>Không có hoạt động nào gần đây</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}