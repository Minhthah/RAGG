import { pgTable, serial, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export interface ScanReport {
  verdict: "clean" | "warning" | "dangerous";
  signatureValid: boolean;
  detectedType: string;
  threats: { code: string; severity: "low" | "medium" | "high"; message: string }[];
  pii: { type: string; count: number; samples: string[] }[];
  urls: string[];
  stats: {
    pages: number;
    words: number;
    lines: number;
    chars: number;
  };
  scannedAt: string;
}

export const documentsTable = pgTable("documents", {
  id: serial("id").primaryKey(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  chunkCount: integer("chunk_count").notNull().default(0),
  status: text("status").notNull().default("processing"),
  summary: text("summary"),
  uploadedBy: text("uploaded_by"),
  sha256: text("sha256"),
  scanVerdict: text("scan_verdict"),
  scanReport: jsonb("scan_report").$type<ScanReport>(),
  extractedText: text("extracted_text"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Document = typeof documentsTable.$inferSelect;
export type InsertDocument = typeof documentsTable.$inferInsert;
