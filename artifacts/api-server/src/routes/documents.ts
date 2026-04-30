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
import { scanFile } from "../lib/scan";
import { emitUploadDone, emitSecurityAlert } from "../lib/socket";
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

const EXTRACT_PREVIEW_MAX = 20_000;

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
    sha256: d.sha256,
    scanVerdict: d.scanVerdict,
    createdAt: d.createdAt.toISOString(),
  };
}

function serializeDocDetail(d: typeof documentsTable.$inferSelect) {
  const text = d.extractedText ?? null;
  const truncated = !!text && text.length > EXTRACT_PREVIEW_MAX;
  return {
    ...serializeDoc(d),
    scanReport: d.scanReport ?? null,
    extractedText: truncated ? text!.slice(0, EXTRACT_PREVIEW_MAX) : text,
    extractedTextTruncated: truncated,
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

router.get("/documents/:id", requireAuth, async (req, res) => {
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
  res.json(serializeDocDetail(doc));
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
        status: "scanning",
        uploadedBy: username,
      })
      .returning();

    if (!doc) {
      res.status(500).json({ message: "Không thể tạo bản ghi tài liệu" });
      return;
    }

    try {
      const { text, pageCount } = await extractText(
        file.buffer,
        file.mimetype,
        file.originalname,
      );

      const { sha256, report } = scanFile({
        buffer: file.buffer,
        declaredMime: file.mimetype,
        filename: file.originalname,
        extractedText: text,
        pageCount,
      });

      // If dangerous, refuse to ingest into RAG and notify clients
      if (report.verdict === "dangerous") {
        const [updated] = await db
          .update(documentsTable)
          .set({
            status: "blocked",
            sha256,
            scanReport: report,
            scanVerdict: report.verdict,
            extractedText: text.slice(0, 200_000),
          })
          .where(eq(documentsTable.id, doc.id))
          .returning();

        await db.insert(logsTable).values({
          level: "error",
          message: `Tài liệu "${doc.filename}" bị chặn do quét phát hiện mối đe doạ (${report.threats.length} cảnh báo).`,
          source: "scan",
          actor: username,
        });
        await db.insert(activityTable).values({
          type: "security",
          message: `Chặn tài liệu nguy hiểm "${doc.filename}"`,
          actor: username,
        });
        emitSecurityAlert({
          documentId: doc.id,
          filename: doc.filename,
          severity: "high",
          message: `Tài liệu "${doc.filename}" đã bị chặn do quét bảo mật.`,
        });

        res.status(200).json(serializeDoc(updated ?? doc));
        return;
      }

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
          sha256,
          scanReport: report,
          scanVerdict: report.verdict,
          extractedText: text.slice(0, 200_000),
        })
        .where(eq(documentsTable.id, doc.id))
        .returning();

      await db.insert(activityTable).values({
        type: "upload",
        message: `Đã nạp tài liệu "${doc.filename}" (${chunks.length} đoạn, kết luận quét: ${report.verdict})`,
        actor: username,
      });
      await db.insert(logsTable).values({
        level: report.verdict === "warning" ? "warn" : "info",
        message: `Tải lên "${doc.filename}" — quét: ${report.verdict}, ${report.threats.length} cảnh báo, ${report.pii.length} loại PII.`,
        source: "documents",
        actor: username,
      });

      if (report.verdict === "warning") {
        emitSecurityAlert({
          documentId: doc.id,
          filename: doc.filename,
          severity: "medium",
          message: `Tài liệu "${doc.filename}" có cảnh báo bảo mật khi quét.`,
        });
      }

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
