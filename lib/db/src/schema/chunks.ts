import { pgTable, serial, text, integer, index } from "drizzle-orm/pg-core";

export const chunksTable = pgTable(
  "chunks",
  {
    id: serial("id").primaryKey(),
    documentId: integer("document_id").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
  },
  (t) => [index("chunks_document_id_idx").on(t.documentId)],
);

export type Chunk = typeof chunksTable.$inferSelect;
export type InsertChunk = typeof chunksTable.$inferInsert;
