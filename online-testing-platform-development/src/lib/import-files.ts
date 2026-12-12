import mammoth from "mammoth";
import { getDocumentProxy } from "unpdf";
import * as XLSX from "xlsx";
import { parseRows, parseTextQuestions, type ImportResult, type ImportedQuestion } from "./import-parse";

export const MAX_IMPORT_BYTES = 4 * 1024 * 1024; // حد Vercel لحجم الطلب ≈ 4.5MB

export class ImportError extends Error {}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

/** HTML الناتج من Word إلى نص؛ النص العريض يُعلَّم بنجمة ★ في نهايته (يُستخدم لتحديد الإجابة الصحيحة). */
function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<\/(?:strong|b)>/gi, "★")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|li|h[1-6]|tr|div)>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " ")
      .replace(/<[^>]+>/g, ""),
  );
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function mergeResults(parts: ImportResult[]): ImportResult {
  return { questions: parts.flatMap((p) => p.questions), warnings: parts.flatMap((p) => p.warnings) };
}

function parseSpreadsheet(wb: XLSX.WorkBook): ImportResult {
  const results: ImportResult[] = [];
  const fallbackLines: string[] = [];
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "" });
    const r = parseRows(rows.map((row) => row.map((c) => String(c ?? ""))));
    if (r.questions.length > 0) results.push(r);
    else rows.forEach((row) => fallbackLines.push(row.map((c) => String(c ?? "").trim()).filter(Boolean).join(" ")));
  }
  if (results.length > 0) return mergeResults(results);

  // ليس بصيغة النموذج: نحاول فهم الصفوف كنص حر
  const r = parseTextQuestions(fallbackLines.join("\n"));
  if (r.questions.length === 0) {
    r.warnings = ["لم يُعثر على صف العناوين (عمود باسم «السؤال»). حمّل النموذج الجاهز واملأه."];
  }
  return r;
}

async function parseDocx(buffer: Buffer): Promise<ImportResult> {
  const { value: html } = await mammoth.convertToHtml({ buffer });

  // أولاً: جداول بصيغة النموذج داخل ملف Word
  const tableResults: ImportResult[] = [];
  for (const t of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const rows = [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((tr) =>
      [...tr[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((td) => stripTags(td[0])),
    );
    const r = parseRows(rows);
    if (r.questions.length > 0) tableResults.push(r);
  }
  if (tableResults.length > 0) return mergeResults(tableResults);

  return parseTextQuestions(htmlToText(html));
}

// ───────────────────────── PDF العربي ─────────────────────────

const AR_RE = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/g;
const LTR_RUN_RE = /[A-Za-z0-9٠-٩۰-۹]+(?:[.,:/\-][A-Za-z0-9٠-٩۰-۹]+)*/g;
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };

const reverseStr = (s: string) => Array.from(s).reverse().join("");

/** يحوّل سطراً مخزَّناً بترتيب بصري (يسار→يمين) إلى الترتيب المنطقي للنص العربي. */
function visualToLogical(visual: string): string {
  const reversed = reverseStr(visual)
    .split("")
    .map((c) => MIRROR[c] ?? c)
    .join("");
  // الأرقام والكلمات اللاتينية تبقى بترتيبها الطبيعي داخل السطر العربي
  return reversed.replace(LTR_RUN_RE, (m) => reverseStr(m));
}

type PdfItem = { str: string; x: number; y: number; w: number; rtl: boolean };

function linesFromItems(items: PdfItem[]): string[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfItem[][] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last[0].y - it.y) <= 3) last.push(it);
    else lines.push([it]);
  }
  return lines
    .map((line) => {
      line.sort((a, b) => a.x - b.x);
      const rtlLine = (line.map((i) => i.str).join("").match(AR_RE) ?? []).length > 0;
      let out = "";
      let prevEnd: number | null = null;
      for (const it of line) {
        // pdf.js يعكس الأجزاء العربية متعددة الحروف إلى الترتيب المنطقي؛ نعيدها بصرياً قبل تجميع السطر
        const piece = rtlLine && it.rtl && it.str.length > 1 ? reverseStr(it.str) : it.str;
        if (prevEnd !== null && it.x - prevEnd > 1.5 && !/\s$/.test(out) && !/^\s/.test(piece)) out += " ";
        out += piece;
        prevEnd = it.x + it.w;
      }
      return rtlLine ? visualToLogical(out) : out;
    })
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

async function parsePdf(buffer: Buffer): Promise<ImportResult> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    const items: PdfItem[] = [];
    for (const raw of tc.items as unknown[]) {
      const it = raw as { str?: string; transform?: number[]; width?: number; dir?: string };
      if (typeof it.str !== "string" || !it.transform) continue;
      if (it.str === "" ) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width ?? 0, rtl: it.dir === "rtl" });
    }
    pages.push(linesFromItems(items).join("\n"));
  }
  const r = parseTextQuestions(pages.join("\n"));
  r.warnings.unshift("تم استخراج النص من PDF؛ راجع الأسئلة والإجابات الصحيحة جيداً قبل الحفظ (قد يختلف الترتيب في بعض الملفات).");
  return r;
}

export async function parseUpload(fileName: string, buffer: Buffer): Promise<ImportResult> {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";

  if (["xlsx", "xlsm", "xls", "ods"].includes(ext)) {
    return parseSpreadsheet(XLSX.read(buffer, { type: "buffer" }));
  }
  if (ext === "csv") {
    return parseSpreadsheet(XLSX.read(buffer.toString("utf8").replace(/^\uFEFF/, ""), { type: "string" }));
  }
  if (ext === "txt") return parseTextQuestions(buffer.toString("utf8"));
  if (ext === "docx") return parseDocx(buffer);
  if (ext === "pdf") return parsePdf(buffer);
  if (ext === "doc") throw new ImportError("ملفات Word القديمة (.doc) غير مدعومة. افتح الملف واحفظه بصيغة .docx ثم أعد رفعه.");
  throw new ImportError("نوع الملف غير مدعوم. الصيغ المدعومة: Excel (xlsx)، Word (docx)، PDF، CSV.");
}

// ───────────────────────── نموذج Excel ─────────────────────────

export function buildTemplate(): Buffer {
  const header = ["القسم", "النوع", "السؤال", "الخيار أ", "الخيار ب", "الخيار ج", "الخيار د", "الإجابة الصحيحة", "كلمات مشتتة", "الدرجة", "المحور"];
  const rows: (string | number)[][] = [
    header,
    ["اختر الإجابة الصحيحة فيما يلي:", "اختيار من متعدد", "ما هو الركن الثالث من أركان الإسلام؟", "شهادة أن لا إله إلا الله", "إقام الصلاة", "إيتاء الزكاة", "صوم رمضان", "ج", "", 1, "أركان الإسلام"],
    ["", "اختيار من متعدد", "كم عدد ركعات تحية المسجد؟", "ركعة واحدة", "ركعتان", "ثلاث ركعات", "أربع ركعات", "ب", "", 1, "آداب المسجد"],
    ["ضع كلمة (صح) أمام العبارة الصحيحة وكلمة (خطأ) أمام العبارة الخاطئة:", "صح وخطأ", "من شروط الصلاة ستر العورة.", "", "", "", "", "صح", "", 1, "الصلاة"],
    ["", "صح وخطأ", "يبدأ صوم اليوم من غروب الشمس.", "", "", "", "", "خطأ", "", 1, "الصيام"],
    ["أكمل الفراغات بالكلمات المناسبة:", "فراغات", "من شروط الصلاة [[الطهارة]] و[[ستر العورة]] واستقبال القبلة.", "", "", "", "", "", "الصيام؛ الزكاة", "", "الصلاة"],
  ];
  const guide: string[][] = [
    ["تعليمات تعبئة النموذج"],
    ["• اترك الصف الأول (العناوين) كما هو، واملأ كل سؤال في صف مستقل."],
    ["• القسم: عنوان القسم (السؤال الأول/الثاني...). يكفي كتابته في أول سؤال من القسم، والأسئلة التالية تتبعه تلقائياً."],
    ["• النوع: اختيار من متعدد  |  صح وخطأ  |  فراغات. (إن تُرك فارغاً يُستنتج تلقائياً)."],
    ["• اختيار من متعدد: اكتب الخيارات في الأعمدة (أ، ب، ج، د) والإجابة الصحيحة حرفاً (أ/ب/ج/د) أو رقماً (1-4) أو نص الخيار نفسه."],
    ["• صح وخطأ: الإجابة الصحيحة تكون «صح» أو «خطأ»."],
    ["• فراغات: ضع الكلمة الصحيحة لكل فراغ بين قوسين مزدوجين داخل الجملة مثل [[الطهارة]]، وفي عمود «كلمات مشتتة» اكتب كلمات إضافية تفصل بينها فاصلة أو ؛"],
    ["• الدرجة والمحور اختياريان (الدرجة الافتراضية 1، وفي الفراغات درجة لكل فراغ)."],
    ["• يمكنك حذف صفوف الأمثلة قبل الاستيراد. بعد رفع الملف ستراجع الأسئلة وتعدّلها قبل حفظها."],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{ wch: 34 }, { wch: 18 }, { wch: 52 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 24 }, { wch: 16 }, { wch: 22 }, { wch: 8 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws, "الأسئلة");
  const gs = XLSX.utils.aoa_to_sheet(guide);
  gs["!cols"] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(wb, gs, "تعليمات");
  wb.Workbook = { Views: [{ RTL: true }] };
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

export type { ImportedQuestion };
