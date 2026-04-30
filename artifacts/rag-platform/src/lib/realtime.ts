import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./auth";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { getListDocumentsQueryKey, getGetDashboardStatsQueryKey, getGetRecentActivityQueryKey, getListLogsQueryKey } from "@workspace/api-client-react";

export function useRealtime() {
  const { token } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token) return;

    const socket = io({
      path: "/api/socket.io",
      auth: { token }
    });

    socket.on("upload_done", (data: { documentId: string, filename: string }) => {
      toast.success(`Tài liệu sẵn sàng: ${data.filename}`);
      queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
    });

    socket.on("security_alert", (data: { level: string, message: string }) => {
      toast.error(`Cảnh báo bảo mật: ${data.message}`, {
        duration: 8000,
      });
      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
      
      // Invalidate all log queries by matching the base key
      // getListLogsQueryKey() returns ['/api/logs'], so we can match by prefix or just invalidate all
      queryClient.invalidateQueries({ queryKey: getListLogsQueryKey() }); 
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, queryClient]);

  return socketRef.current;
}