import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiZodIndex = resolve(__dirname, "..", "api-zod", "src", "index.ts");

writeFileSync(
  apiZodIndex,
  `// Re-exports only the Zod schemas; TypeScript types are inferred via z.infer.
export * from "./generated/api";
`,
);
