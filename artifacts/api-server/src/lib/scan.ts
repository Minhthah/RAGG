import { createHash } from "node:crypto";
import type { ScanReport } from "@workspace/db";

const PDF_MAGIC = Buffer.from("%PDF-");

const PDF_THREAT_TOKENS: { token: string; code: string; severity: "low" | "medium" | "high"; message: string }[] = [
  { token: "/JavaScript", code: "PDF_JAVASCRIPT", severity: "high", message: "Tài liệu PDF chứa mã JavaScript có thể tự thực thi." },
  { token: "/JS", code: "PDF_JS_ACTION", severity: "high", message: "Tài liệu PDF chứa hành động JS." },
  { token: "/Launch", code: "PDF_LAUNCH", severity: "high", message: "Tài liệu PDF chứa hành động Launch (mở chương trình ngoài)." },
  { token: "/OpenAction", code: "PDF_OPENACTION", severity: "medium", message: "Tài liệu PDF chứa OpenAction (chạy hành động khi mở)." },
  { token: "/AA", code: "PDF_AUTO_ACTION", severity: "medium", message: "Tài liệu PDF có Auto Action (kích hoạt theo sự kiện)." },
  { token: "/EmbeddedFile", code: "PDF_EMBEDDED_FILE", severity: "medium", message: "Tài liệu PDF có tệp đính kèm bên trong." },
  { token: "/RichMedia", code: "PDF_RICHMEDIA", severity: "medium", message: "Tài liệu PDF có nội dung Rich Media (Flash/3D)." },
  { token: "/SubmitForm", code: "PDF_SUBMIT_FORM", severity: "low", message: "Tài liệu PDF có biểu mẫu gửi dữ liệu ra ngoài." },
  { token: "/URI", code: "PDF_URI", severity: "low", message: "Tài liệu PDF chứa liên kết URI." },
];

const TEXT_THREAT_PATTERNS: { regex: RegExp; code: string; severity: "low" | "medium" | "high"; message: string }[] = [
  { regex: /<script\b[^>]*>/i, code: "HTML_SCRIPT_TAG", severity: "high", message: "Phát hiện thẻ <script> trong nội dung." },
  { regex: /\beval\s*\(/i, code: "JS_EVAL", severity: "high", message: "Phát hiện gọi hàm eval()." },
  { regex: /\bdocument\.write\s*\(/i, code: "JS_DOCUMENT_WRITE", severity: "medium", message: "Phát hiện document.write()." },
  { regex: /powershell\s+-(?:enc|e |encodedcommand)/i, code: "PS_ENCODED", severity: "high", message: "Phát hiện lệnh PowerShell mã hoá." },
  { regex: /cmd\.exe\s+\/c\s+/i, code: "CMD_EXEC", severity: "high", message: "Phát hiện lệnh cmd.exe /c." },
  { regex: /\bbase64,[A-Za-z0-9+/=]{200,}/i, code: "EMBEDDED_BASE64", severity: "medium", message: "Phát hiện chuỗi base64 lớn nhúng trong nội dung." },
  { regex: /(?:union\s+select|drop\s+table|insert\s+into\s+\w+\s+values)/i, code: "SQL_INJECTION_HINT", severity: "medium", message: "Phát hiện mẫu lệnh SQL khả nghi." },
  { regex: /(?:rm\s+-rf\s+\/|wget\s+http|curl\s+http\S+\s*\|\s*sh)/i, code: "SHELL_PAYLOAD", severity: "high", message: "Phát hiện chuỗi lệnh shell nguy hiểm." },
  { regex: /ignore\s+(?:all\s+)?previous\s+instructions/i, code: "PROMPT_INJECTION", severity: "medium", message: "Phát hiện nỗ lực prompt injection." },
];

function luhnValid(num: string): boolean {
  const digits = num.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i]!, 10);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function maskMiddle(s: string, keep: number = 2): string {
  if (s.length <= keep * 2) return s;
  return s.slice(0, keep) + "•".repeat(Math.max(3, s.length - keep * 2)) + s.slice(-keep);
}

function detectPii(text: string): ScanReport["pii"] {
  const out: ScanReport["pii"] = [];

  const emails = Array.from(
    new Set(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? []),
  );
  if (emails.length) {
    out.push({
      type: "Email",
      count: emails.length,
      samples: emails.slice(0, 5).map((e) => {
        const [local, dom] = e.split("@");
        return `${(local ?? "").slice(0, 2)}•••@${dom ?? ""}`;
      }),
    });
  }

  const phones = Array.from(
    new Set(
      (text.match(/(?<!\d)(?:\+?84|0)(?:3|5|7|8|9)\d{8}(?!\d)/g) ?? []).map((p) =>
        p.replace(/\s+/g, ""),
      ),
    ),
  );
  if (phones.length) {
    out.push({
      type: "Số điện thoại Việt Nam",
      count: phones.length,
      samples: phones.slice(0, 5).map((p) => maskMiddle(p, 3)),
    });
  }

  const idMatches = Array.from(
    new Set(text.match(/(?<!\d)(?:\d{9}|\d{12})(?!\d)/g) ?? []),
  );
  const ids = idMatches.filter((m) => m.length === 9 || m.length === 12);
  if (ids.length) {
    out.push({
      type: "Số CMND/CCCD (9 hoặc 12 chữ số)",
      count: ids.length,
      samples: ids.slice(0, 5).map((p) => maskMiddle(p, 3)),
    });
  }

  const cardCandidates = Array.from(
    new Set(text.match(/(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g) ?? []),
  );
  const cards = cardCandidates
    .map((c) => c.replace(/[ -]/g, ""))
    .filter((c) => c.length >= 13 && c.length <= 19 && luhnValid(c));
  if (cards.length) {
    out.push({
      type: "Thẻ tín dụng (Luhn hợp lệ)",
      count: cards.length,
      samples: cards.slice(0, 5).map((c) => `${c.slice(0, 4)} •••• •••• ${c.slice(-4)}`),
    });
  }

  const ipMatches: string[] = text.match(/(?<!\d)(?:\d{1,3}\.){3}\d{1,3}(?!\d)/g) ?? [];
  const ips = Array.from(
    new Set(
      ipMatches.filter((ip: string) =>
        ip
          .split(".")
          .every((p: string) => parseInt(p, 10) >= 0 && parseInt(p, 10) <= 255),
      ),
    ),
  );
  if (ips.length) {
    out.push({
      type: "Địa chỉ IP",
      count: ips.length,
      samples: ips.slice(0, 5),
    });
  }

  const accounts = Array.from(
    new Set(
      text.match(/\b(?:STK|stk|tài khoản|TK|account)\s*[:#]?\s*(\d{8,16})\b/g) ?? [],
    ),
  );
  if (accounts.length) {
    out.push({
      type: "Số tài khoản ngân hàng",
      count: accounts.length,
      samples: accounts.slice(0, 5).map((a) => {
        const num = a.replace(/\D/g, "");
        return maskMiddle(num, 3);
      }),
    });
  }

  return out;
}

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  return Array.from(new Set(matches)).slice(0, 50);
}

function detectFileType(buffer: Buffer, declaredMime: string, filename: string): { detected: string; signatureValid: boolean } {
  const lname = filename.toLowerCase();
  if (buffer.length >= 5 && buffer.subarray(0, 5).equals(PDF_MAGIC)) {
    const isPdfDeclared = declaredMime === "application/pdf" || lname.endsWith(".pdf");
    return { detected: "application/pdf", signatureValid: isPdfDeclared };
  }
  // Check if it's plausibly text (no NULs in first 1KB, mostly printable)
  const sample = buffer.subarray(0, Math.min(1024, buffer.length));
  let nuls = 0;
  let nonPrintable = 0;
  for (const b of sample) {
    if (b === 0) nuls++;
    else if (b < 9 || (b > 13 && b < 32)) nonPrintable++;
  }
  const isLikelyText = nuls === 0 && nonPrintable / Math.max(1, sample.length) < 0.05;
  if (isLikelyText) {
    const isTxtDeclared = declaredMime === "text/plain" || lname.endsWith(".txt");
    return { detected: "text/plain", signatureValid: isTxtDeclared };
  }
  return { detected: "application/octet-stream", signatureValid: false };
}

export interface ScanInput {
  buffer: Buffer;
  declaredMime: string;
  filename: string;
  extractedText: string;
  pageCount: number;
}

export function scanFile(input: ScanInput): { sha256: string; report: ScanReport } {
  const { buffer, declaredMime, filename, extractedText, pageCount } = input;

  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const { detected, signatureValid } = detectFileType(buffer, declaredMime, filename);

  const threats: ScanReport["threats"] = [];

  if (!signatureValid) {
    threats.push({
      code: "MIME_MISMATCH",
      severity: "medium",
      message: `Chữ ký tệp (${detected}) không khớp với định dạng khai báo (${declaredMime || "không rõ"}).`,
    });
  }

  if (detected === "application/pdf") {
    const head = buffer.subarray(0, Math.min(buffer.length, 256 * 1024)).toString("latin1");
    for (const t of PDF_THREAT_TOKENS) {
      if (head.includes(t.token)) {
        threats.push({ code: t.code, severity: t.severity, message: t.message });
      }
    }
  }

  for (const p of TEXT_THREAT_PATTERNS) {
    if (p.regex.test(extractedText)) {
      threats.push({ code: p.code, severity: p.severity, message: p.message });
    }
  }

  const pii = detectPii(extractedText);
  const urls = extractUrls(extractedText);

  const words = extractedText.trim() ? extractedText.trim().split(/\s+/).length : 0;
  const lines = extractedText ? extractedText.split(/\r?\n/).length : 0;
  const chars = extractedText.length;

  const hasHigh = threats.some((t) => t.severity === "high");
  const hasMedium = threats.some((t) => t.severity === "medium");
  const verdict: ScanReport["verdict"] = hasHigh
    ? "dangerous"
    : hasMedium || pii.length > 0
      ? "warning"
      : "clean";

  const report: ScanReport = {
    verdict,
    signatureValid,
    detectedType: detected,
    threats,
    pii,
    urls,
    stats: { pages: pageCount, words, lines, chars },
    scannedAt: new Date().toISOString(),
  };

  return { sha256, report };
}
