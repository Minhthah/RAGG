import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { verifyToken, type AuthPayload } from "./jwt";
import { logger } from "./logger";

interface AuthedSocket extends Socket {
  data: { user?: AuthPayload };
}

let io: SocketIOServer | null = null;

export function createSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    path: "/api/socket.io",
    cors: { origin: true, credentials: true },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.["token"] as string | undefined) ??
        (socket.handshake.query?.["token"] as string | undefined);
      if (!token) {
        next(new Error("missing token"));
        return;
      }
      (socket as AuthedSocket).data.user = verifyToken(token);
      next();
    } catch {
      next(new Error("invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const user = (socket as AuthedSocket).data.user;
    logger.info({ userId: user?.userId }, "socket connected");
    socket.on("disconnect", () => {
      logger.info({ userId: user?.userId }, "socket disconnected");
    });
  });

  return io;
}

export function emitUploadDone(payload: {
  documentId: number;
  filename: string;
}): void {
  io?.emit("upload_done", payload);
}

export function emitSecurityAlert(payload: {
  level?: "info" | "warn" | "error";
  severity?: "low" | "medium" | "high";
  message: string;
  documentId?: number;
  filename?: string;
}): void {
  io?.emit("security_alert", payload);
}
