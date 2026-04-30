import { Router, type IRouter } from "express";
import multer from "multer";
import { desc, eq } from "drizzle-orm";
import {
  db,
  documentsTable,
  chunksTable,
  activityTable,
  logsTable,
} from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import {
  chunkText,
  extractText,
  summarizeDocument,
} from "../lib/rag";
import { emitUploadDone } from "../lib/socket";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const ALLOWED_MIME = new Set([
  "application/pdf",
  "text/plain",
  "application/octet-stream",
]);

function serializeDoc(d: typeof documentsTable.$inferSelect) {
  return {
    id: d.id,
    filename: d.filename,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    chunkCount: d.chunkCount,
    status: d.status,
    summary: d.summary,
    uploadedBy: d.uploadedBy,
    createdAt: d.createdAt.toISOString(),
  };
}

router.get("/documents", requireAuth, async (_req, res) => {
  const rows = await db
    .select()
    .from(documentsTable)
    .orderBy(desc(documentsTable.createdAt))
    .limit(200);
  res.json(rows.map(serializeDoc));
});

router.post(
  "/documents/upload",
  requireAuth,
  upload.single("file"),
  async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ message: "Thiếu tệp tin" });
      return;
    }
    const mimeOk =
      ALLOWED_MIME.has(file.mimetype) ||
      /\.(pdf|txt)$/i.test(file.originalname);
    if (!mimeOk) {
      res.status(400).json({ message: "Chỉ chấp nhận tệp PDF hoặc TXT" });
      return;
    }

    const username = req.user!.username;
    const [doc] = await db
      .insert(documentsTable)
      .values({
        filename: file.originalname,
        mimeType: file.mimetype || "application/octet-stream",
        sizeBytes: file.size,
        status: "processing",
        uploadedBy: username,
      })
      .returning();

    if (!doc) {
      res.status(500).json({ message: "Không thể tạo bản ghi tài liệu" });
      return;
    }

    try {
      const text = await extractText(
        file.buffer,
        file.mimetype,
        file.originalname,
      );
      const chunks = chunkText(text);

      if (chunks.length > 0) {
        await db.insert(chunksTable).values(
          chunks.map((content, i) => ({
            documentId: doc.id,
            chunkIndex: i,
            content,
          })),
        );
      }

      const summary = await summarizeDocument(text);

      const [updated] = await db
        .update(documentsTable)
        .set({
          status: "ready",
          chunkCount: chunks.length,
          summary,
        })
        .where(eq(documentsTable.id, doc.id))
        .returning();

      await db.insert(activityTable).values({
        type: "upload",
        message: `Đã nạp tài liệu "${doc.filename}" (${chunks.length} đoạn)`,
        actor: username,
      });
      await db.insert(logsTable).values({
        level: "info",
        message: `Tải lên thành công "${doc.filename}" (${chunks.length} đoạn)`,
        source: "documents",
        actor: username,
      });

      emitUploadDone({ documentId: doc.id, filename: doc.filename });

      res.json(serializeDoc(updated ?? doc));
    } catch (err) {
      logger.error({ err, docId: doc.id }, "Document processing failed");
      await db
        .update(documentsTable)
        .set({ status: "error" })
        .where(eq(documentsTable.id, doc.id));
      await db.insert(logsTable).values({
        level: "error",
        message: `Xử lý tài liệu "${doc.filename}" thất bại: ${
          err instanceof Error ? err.message : String(err)
        }`,
        source: "documents",
        actor: username,
      });
      res.status(500).json({ message: "Xử lý tài liệu thất bại" });
    }
  },
);

router.delete("/documents/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: "ID không hợp lệ" });
    return;
  }
  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, id))
    .limit(1);
  if (!doc) {
    res.status(404).json({ message: "Không tìm thấy tài liệu" });
    return;
  }

  await db.delete(chunksTable).where(eq(chunksTable.documentId, id));
  await db.delete(documentsTable).where(eq(documentsTable.id, id));

  await db.insert(activityTable).values({
    type: "upload",
    message: `Đã xoá tài liệu "${doc.filename}"`,
    actor: req.user!.username,
  });
  await db.insert(logsTable).values({
    level: "warn",
    message: `Xoá tài liệu "${doc.filename}"`,
    source: "documents",
    actor: req.user!.username,
  });

  res.json({ success: true });
});

export default router;
