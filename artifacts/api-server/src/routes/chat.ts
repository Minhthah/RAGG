import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import {
  db,
  chatMessagesTable,
  activityTable,
  logsTable,
} from "@workspace/db";
import { SendChatMessageBody as ChatBody } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { chatWithRAG } from "../lib/rag";

const router: IRouter = Router();

interface SourceJson {
  documentId: number;
  filename: string;
  chunkIndex: number;
  snippet: string;
}

router.get("/chat/history", requireAuth, async (req, res) => {
  const userId = req.user!.userId;
  const rows = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.userId, userId))
    .orderBy(asc(chatMessagesTable.createdAt))
    .limit(200);
  res.json(
    rows.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      sources: (m.sources as SourceJson[] | null) ?? [],
      latencyMs: m.latencyMs,
      createdAt: m.createdAt.toISOString(),
    })),
  );
});

router.post("/chat", requireAuth, async (req, res) => {
  const parsed = ChatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Tin nhắn không hợp lệ" });
    return;
  }
  const userId = req.user!.userId;
  const username = req.user!.username;
  const { message } = parsed.data;

  const recent = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.userId, userId))
    .orderBy(asc(chatMessagesTable.createdAt))
    .limit(20);

  const history = recent.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  await db.insert(chatMessagesTable).values({
    userId,
    role: "user",
    content: message,
    sources: [],
  });

  const result = await chatWithRAG(message, history);

  await db.insert(chatMessagesTable).values({
    userId,
    role: "assistant",
    content: result.answer,
    sources: result.sources,
    latencyMs: result.latencyMs,
  });

  await db.insert(activityTable).values({
    type: "chat",
    message: `Câu hỏi mới từ ${username}: "${message.slice(0, 80)}${
      message.length > 80 ? "…" : ""
    }"`,
    actor: username,
  });
  await db.insert(logsTable).values({
    level: "info",
    message: `Trả lời câu hỏi (${result.latencyMs}ms, ${result.sources.length} nguồn)`,
    source: "chat",
    actor: username,
  });

  res.json({
    answer: result.answer,
    sources: result.sources,
    latencyMs: result.latencyMs,
  });
});

// Suppress unused-import warning for `and` if not used elsewhere
void and;

export default router;
