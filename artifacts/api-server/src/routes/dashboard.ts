import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

interface CountRow extends Record<string, unknown> {
  count: string;
}

interface AvgRow extends Record<string, unknown> {
  avg: string | null;
}

interface ActivityRow extends Record<string, unknown> {
  id: number;
  type: string;
  message: string;
  actor: string | null;
  created_at: Date;
}

interface LatencyRow extends Record<string, unknown> {
  bucket: Date;
  avg_ms: string | null;
  count: string;
}

router.get("/dashboard/stats", requireAuth, async (_req, res) => {
  const [docs] = (
    await db.execute<CountRow>(sql`SELECT COUNT(*)::text AS count FROM documents`)
  ).rows;
  const [chunks] = (
    await db.execute<CountRow>(sql`SELECT COUNT(*)::text AS count FROM chunks`)
  ).rows;
  const [chats] = (
    await db.execute<CountRow>(
      sql`SELECT COUNT(*)::text AS count FROM chat_messages WHERE created_at > now() - interval '24 hours'`,
    )
  ).rows;
  const [users] = (
    await db.execute<CountRow>(sql`SELECT COUNT(*)::text AS count FROM users`)
  ).rows;
  const [alerts] = (
    await db.execute<CountRow>(
      sql`SELECT COUNT(*)::text AS count FROM logs WHERE level IN ('warn', 'error') AND created_at > now() - interval '24 hours'`,
    )
  ).rows;
  const [avg] = (
    await db.execute<AvgRow>(
      sql`SELECT AVG(latency_ms)::text AS avg FROM chat_messages WHERE role = 'assistant' AND created_at > now() - interval '24 hours'`,
    )
  ).rows;
  const [storage] = (
    await db.execute<AvgRow>(
      sql`SELECT COALESCE(SUM(size_bytes), 0)::text AS avg FROM documents`,
    )
  ).rows;

  res.json({
    documentCount: Number(docs?.count ?? 0),
    chunkCount: Number(chunks?.count ?? 0),
    chatCount: Number(chats?.count ?? 0),
    avgLatencyMs: Math.round(Number(avg?.avg ?? 0)),
    queueSize: 0,
    userCount: Number(users?.count ?? 0),
    alertCount: Number(alerts?.count ?? 0),
    storageBytes: Number(storage?.avg ?? 0),
  });
});

router.get("/dashboard/activity", requireAuth, async (_req, res) => {
  const rows = (
    await db.execute<ActivityRow>(
      sql`SELECT id, type, message, actor, created_at FROM activity ORDER BY created_at DESC LIMIT 20`,
    )
  ).rows;
  res.json(
    rows.map((r) => ({
      id: r.id,
      type: r.type,
      message: r.message,
      actor: r.actor,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  );
});

router.get("/dashboard/query-latency", requireAuth, async (_req, res) => {
  const rows = (
    await db.execute<LatencyRow>(sql`
      SELECT date_trunc('hour', created_at) AS bucket,
             AVG(latency_ms)::text AS avg_ms,
             COUNT(*)::text AS count
      FROM chat_messages
      WHERE role = 'assistant'
        AND latency_ms IS NOT NULL
        AND created_at > now() - interval '24 hours'
      GROUP BY bucket
      ORDER BY bucket ASC
    `)
  ).rows;
  res.json(
    rows.map((r) => ({
      bucket: new Date(r.bucket).toISOString(),
      avgMs: Math.round(Number(r.avg_ms ?? 0)),
      count: Number(r.count ?? 0),
    })),
  );
});

export default router;
