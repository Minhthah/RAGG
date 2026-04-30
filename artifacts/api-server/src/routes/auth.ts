import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { eq } from "drizzle-orm";
import { db, usersTable, logsTable, activityTable } from "@workspace/db";
import { LoginBody } from "@workspace/api-zod";
import { signToken } from "../lib/jwt";
import { requireAuth } from "../middlewares/auth";
import { emitSecurityAlert } from "../lib/socket";

const router: IRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 60_000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau." },
});

router.post("/auth/login", loginLimiter, async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Yêu cầu không hợp lệ" });
    return;
  }
  const { username, password } = parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await db.insert(logsTable).values({
      level: "warn",
      message: `Đăng nhập thất bại cho người dùng "${username}"`,
      source: "auth",
      actor: username,
    });
    emitSecurityAlert({
      level: "warn",
      message: `Đăng nhập thất bại: ${username}`,
    });
    res.status(401).json({ message: "Tên đăng nhập hoặc mật khẩu không đúng" });
    return;
  }

  const token = signToken({
    userId: user.id,
    username: user.username,
    role: user.role,
  });

  await db.insert(activityTable).values({
    type: "login",
    message: `Người dùng ${user.username} đã đăng nhập`,
    actor: user.username,
  });
  await db.insert(logsTable).values({
    level: "info",
    message: `Người dùng "${user.username}" đăng nhập thành công`,
    source: "auth",
    actor: user.username,
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.get("/auth/me", requireAuth, async (req, res) => {
  const userId = req.user!.userId;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!user) {
    res.status(404).json({ message: "Không tìm thấy người dùng" });
    return;
  }
  res.json({
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  });
});

export default router;
