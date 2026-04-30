import jwt from "jsonwebtoken";

const SECRET = process.env["SESSION_SECRET"];
if (!SECRET) {
  throw new Error("SESSION_SECRET must be set");
}

export interface AuthPayload {
  userId: number;
  username: string;
  role: string;
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, SECRET as string, { expiresIn: "7d" });
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, SECRET as string) as jwt.JwtPayload &
    AuthPayload;
  return {
    userId: decoded.userId,
    username: decoded.username,
    role: decoded.role,
  };
}
