import type { Request, Response, NextFunction } from "express";
import { verifyToken, type AuthPayload } from "../lib/jwt";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ message: "Thiếu token xác thực" });
    return;
  }
  try {
    req.user = verifyToken(match[1]!);
    next();
  } catch {
    res.status(401).json({ message: "Token không hợp lệ" });
  }
}
