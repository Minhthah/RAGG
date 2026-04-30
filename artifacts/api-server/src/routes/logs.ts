import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { db, logsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/logs", requireAuth, async (req, res) => {
  const level = typeof req.query["level"] === "string" ? req.query["level"] : "";
  const builder = db.select().from(logsTable);
  const rows = await (level
    ? builder.where(eq(logsTable.level, level)).orderBy(desc(logsTable.createdAt)).limit(200)
    : builder.orderBy(desc(logsTable.createdAt)).limit(200));

  res.json(
    rows.map((r) => ({
      id: r.id,
      level: r.level,
      message: r.message,
      source: r.source,
      actor: r.actor,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

export default router;
