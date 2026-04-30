import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { ai } from "@workspace/integrations-gemini-ai";
import { logger } from "./logger";

export interface RetrievedChunk {
  documentId: number;
  filename: string;
  chunkIndex: number;
  snippet: string;
  score: number;
}

export interface RagAnswer {
  answer: string;
  sources: {
    documentId: number;
    filename: string;
    chunkIndex: number;
    snippet: string;
  }[];
  latencyMs: number;
}

const CHUNK_SIZE = 1200;
const CHUNK_OVERLAP = 150;
const RETRIEVE_K = 4;
const SNIPPET_MAX = 320;

export function chunkText(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const out: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const end = Math.min(i + CHUNK_SIZE, cleaned.length);
    out.push(cleaned.slice(i, end).trim());
    if (end === cleaned.length) break;
    i = end - CHUNK_OVERLAP;
  }
  return out.filter(Boolean);
}

export interface ExtractResult {
  text: string;
  pageCount: number;
}

export async function extractText(
  buffer: Buffer,
  mimeType: string,
  filename: string,
): Promise<ExtractResult> {
  if (mimeType === "text/plain" || filename.toLowerCase().endsWith(".txt")) {
    const text = buffer.toString("utf-8");
    return { text, pageCount: 0 };
  }
  if (
    mimeType === "application/pdf" ||
    filename.toLowerCase().endsWith(".pdf")
  ) {
    // Use pdfjs-dist legacy build — works in Node without canvas/DOM polyfills
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
    });
    const doc = await loadingTask.promise;
    const pages: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((it) => ("str" in it ? it.str : ""))
        .join(" ");
      pages.push(pageText);
      page.cleanup();
    }
    const pageCount = doc.numPages;
    await doc.destroy();
    return { text: pages.join("\n\n"), pageCount };
  }
  throw new Error(`Định dạng tệp không hỗ trợ: ${mimeType}`);
}

interface ChunkRow extends Record<string, unknown> {
  document_id: number;
  filename: string;
  chunk_index: number;
  content: string;
  score: number;
}

const VI_STOPWORDS = new Set([
  "và","là","của","có","cho","với","để","trong","khi","như","này","đó","các","những","một","được","không","đã","sẽ","thì","mà","tại","từ","bằng","theo","hay","hoặc","nhưng","cũng","còn","nên","phải","đang","vẫn","rất","quá","ạ","à","ơi","ừ","ờ","sao","đâu","gì","ai","nào","khi","bao","nhiêu","mấy","làm","thế","bị","hơn","kém","ra","vào","lên","xuống","đi","đến","tới","về","trên","dưới","ngoài","sau","trước","giữa","an","của","do","bởi","vì","nếu","cái","con","chiếc","đều","mỗi","mọi","tất","cả","gì","đó","này","kia","ấy","đây","đấy","the","a","an","is","are","was","were","be","been","being","have","has","had","do","does","did","will","would","should","can","could","may","might","must","shall","of","in","on","at","to","for","with","by","from","about","as","and","or","but","if","then","than","this","that","these","those","i","you","he","she","it","we","they"
]);

function buildTsQuery(query: string): string | null {
  const tokens = query
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !VI_STOPWORDS.has(t));
  if (tokens.length === 0) return null;
  return Array.from(new Set(tokens)).join(" | ");
}

export async function retrieveChunks(
  query: string,
  k: number = RETRIEVE_K,
): Promise<RetrievedChunk[]> {
  const tsqStr = buildTsQuery(query);
  let rows: ChunkRow[] = [];

  if (tsqStr) {
    const tsq = await db.execute<ChunkRow>(sql`
      SELECT c.document_id, d.filename, c.chunk_index, c.content,
             ts_rank(to_tsvector('simple', c.content), to_tsquery('simple', ${tsqStr}))::float AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE to_tsvector('simple', c.content) @@ to_tsquery('simple', ${tsqStr})
      ORDER BY score DESC
      LIMIT ${k}
    `);
    rows = tsq.rows;
  }

  if (rows.length === 0) {
    const like = `%${query.replace(/[%_\\]/g, "")}%`;
    const ilike = await db.execute<ChunkRow>(sql`
      SELECT c.document_id, d.filename, c.chunk_index, c.content, 0.0::float AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.content ILIKE ${like}
      ORDER BY c.id DESC
      LIMIT ${k}
    `);
    rows = ilike.rows;
  }

  return rows.map((r) => ({
    documentId: r.document_id,
    filename: r.filename,
    chunkIndex: r.chunk_index,
    snippet:
      r.content.length > SNIPPET_MAX
        ? r.content.slice(0, SNIPPET_MAX) + "…"
        : r.content,
    score: Number(r.score) || 0,
  }));
}

const SYSTEM_PROMPT = `Bạn là trợ lý nội bộ của doanh nghiệp, trả lời câu hỏi DỰA TRÊN các đoạn tài liệu được cung cấp.
Quy tắc:
- Trả lời bằng tiếng Việt, ngắn gọn, chính xác, có dẫn chứng.
- Khi trích dẫn, ghi rõ tên tệp nguồn ở cuối câu trong dấu ngoặc vuông, ví dụ: [policy.pdf].
- Nếu thông tin không có trong các đoạn được cung cấp, hãy nói rõ rằng bạn không tìm thấy trong kho tài liệu.
- Không bịa đặt thông tin.`;

export async function chatWithRAG(
  message: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
): Promise<RagAnswer> {
  const start = Date.now();
  const retrieved = await retrieveChunks(message);

  const context = retrieved.length
    ? retrieved
        .map(
          (c, i) =>
            `[#${i + 1} | ${c.filename} | đoạn ${c.chunkIndex}]\n${c.snippet}`,
        )
        .join("\n\n")
    : "(Không tìm thấy đoạn tài liệu liên quan trong kho.)";

  const conversation = history
    .slice(-6)
    .map(
      (m) => `${m.role === "user" ? "Người dùng" : "Trợ lý"}: ${m.content}`,
    )
    .join("\n");

  const prompt = `${SYSTEM_PROMPT}

NGỮ CẢNH TÀI LIỆU:
${context}

${conversation ? `LỊCH SỬ HỘI THOẠI:\n${conversation}\n` : ""}CÂU HỎI:
${message}

TRẢ LỜI:`;

  let answer: string;
  try {
    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });
    answer =
      resp.text?.trim() ??
      "Xin lỗi, tôi không thể tạo câu trả lời ngay lúc này.";
  } catch (err) {
    logger.error({ err }, "Gemini chat failed");
    answer =
      "Xin lỗi, đã xảy ra lỗi khi gọi mô hình ngôn ngữ. Vui lòng thử lại.";
  }

  return {
    answer,
    sources: retrieved.map((c) => ({
      documentId: c.documentId,
      filename: c.filename,
      chunkIndex: c.chunkIndex,
      snippet: c.snippet,
    })),
    latencyMs: Date.now() - start,
  };
}

export async function summarizeDocument(text: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    const head = text.slice(0, 8000);
    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Tóm tắt tài liệu sau bằng tiếng Việt trong 1-2 câu, tập trung vào nội dung chính:\n\n${head}`,
    });
    return resp.text?.trim() ?? null;
  } catch (err) {
    logger.warn({ err }, "Document summarization failed");
    return null;
  }
}
