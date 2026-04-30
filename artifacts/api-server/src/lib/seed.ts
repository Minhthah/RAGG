import bcrypt from "bcryptjs";
import { db, usersTable, logsTable } from "@workspace/db";
import { logger } from "./logger";

export async function seedDefaultAdmin(): Promise<void> {
  const existing = await db.select().from(usersTable).limit(1);
  if (existing.length > 0) return;

  const passwordHash = await bcrypt.hash("admin123", 10);
  const [admin] = await db
    .insert(usersTable)
    .values({
      username: "admin",
      passwordHash,
      role: "admin",
    })
    .returning();

  await db.insert(logsTable).values({
    level: "info",
    message: "Tạo tài khoản quản trị mặc định (admin/admin123)",
    source: "seed",
    actor: admin?.username ?? "system",
  });

  logger.info(
    "Seeded default admin user. Username: admin, Password: admin123 (please change immediately).",
  );
}
