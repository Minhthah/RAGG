import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import { 
  LayoutDashboard, 
  Files, 
  MessageSquare, 
  Terminal,
  LogOut,
  ShieldAlert
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { user, logout, isLoading } = useAuth();
  const [location] = useLocation();
  useRealtime(); // Initialize websocket connection

  const navigation = [
    { name: "Bảng điều khiển", href: "/dashboard", icon: LayoutDashboard },
    { name: "Tài liệu", href: "/upload", icon: Files },
    { name: "Trò chuyện", href: "/chat", icon: MessageSquare },
    { name: "Nhật ký", href: "/logs", icon: Terminal },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-r bg-card/50 flex flex-col border-b md:border-b-0">
        <div className="p-6 flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight tracking-tight">Atlas RAG</h1>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Mạng lưới phân tích</p>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
            const isActive = location === item.href || location.startsWith(`${item.href}/`);
            return (
              <Link key={item.name} href={item.href}>
                <div
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <item.icon size={18} />
                  {item.name}
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t mt-auto">
          <div className="flex items-center justify-between mb-4 px-2">
            <div className="flex flex-col">
              {isLoading || !user ? (
                <>
                  <Skeleton className="h-4 w-24 mb-1" />
                  <Skeleton className="h-3 w-16" />
                </>
              ) : (
                <>
                  <span className="text-sm font-medium">{user.username}</span>
                  <span className="text-xs text-muted-foreground capitalize">{user.role}</span>
                </>
              )}
            </div>
          </div>
          <Button 
            variant="outline" 
            className="w-full justify-start gap-2 text-muted-foreground"
            onClick={logout}
          >
            <LogOut size={16} />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto max-w-6xl">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}