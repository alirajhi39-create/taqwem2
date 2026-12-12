import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { questions, settings } from "@/db/schema";
import {
  DEFAULT_SETTINGS,
  blankCount,
  ordinal,
  type ExamFull,
  type ExamPublic,
  type ExamSettings,
  type FullQuestion,
  type Part,
  type QuestionKind,
} from "@/lib/exam";

export async function loadPartTitles(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings).where(eq(settings.key, "parts")).limit(1);
  const v = rows[0]?.value as { titles?: Record<string, string> } | undefined;
  return v?.titles ?? {};
}

export async function loadExamSettings(): Promise<ExamSettings> {
  const rows = await db.select().from(settings).where(eq(settings.key, "exam_options")).limit(1);
  const v = (rows[0]?.value ?? {}) as Partial<ExamSettings>;
  return {
    shuffleAnswers: typeof v.shuffleAnswers === "boolean" ? v.shuffleAnswers : DEFAULT_SETTINGS.shuffleAnswers,
    showScore: typeof v.showScore === "boolean" ? v.showScore : DEFAULT_SETTINGS.showScore,
  };
}

export async function saveExamSettings(patch: Partial<ExamSettings>): Promise<ExamSettings> {
  const next = { ...(await loadExamSettings()), ...patch };
  await db
    .insert(settings)
    .values({ key: "exam_options", value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

export async function setPartTitle(part: number, title: string): Promise<void> {
  const titles = await loadPartTitles();
  titles[String(part)] = title;
  await db
    .insert(settings)
    .values({ key: "parts", value: { titles } })
    .onConflictDoUpdate({ target: settings.key, set: { value: { titles }, updatedAt: new Date() } });
}

/** يعيد المحاولة مرة واحدة: يعالج انقطاع الاتصال الخامل مع Neon وبدء تشغيل القاعدة بعد السكون. */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error("db operation failed, retrying once:", err instanceof Error ? err.message : err);
    await new Promise((r) => setTimeout(r, 800));
    return await fn();
  }
}

/** يحمّل الاختبار كاملاً (مع الإجابات الصحيحة) — للخادم ولوحة المعلم فقط. */
export function loadExamFull(): Promise<ExamFull> {
  return withRetry(loadExamOnce);
}

async function loadExamOnce(): Promise<ExamFull> {
  await ensureTables();
  const [rows, titles, examSettings] = await Promise.all([
    db.select().from(questions).orderBy(asc(questions.part), asc(questions.position), asc(questions.id)),
    loadPartTitles(),
    loadExamSettings(),
  ]);

  const partNumbers = [...new Set(rows.map((r) => r.part))].sort((a, b) => a - b);
  const parts: Part[] = [];
  const out: FullQuestion[] = [];

  partNumbers.forEach((p, pi) => {
    const list = rows.filter((r) => r.part === p);
    let marks = 0;
    list.forEach((r, i) => {
      const kind = r.kind as QuestionKind;
      const blanks = kind === "blanks" ? blankCount(r.text) : 0;
      const points = kind === "blanks" ? blanks : r.points;
      marks += points;
      out.push({
        id: r.id,
        part: p,
        partIndex: pi + 1,
        no: i + 1,
        label: `${pi + 1}-${i + 1}`,
        kind,
        text: r.text,
        options: Array.isArray(r.options) ? r.options : [],
        topic: r.topic ?? "",
        points,
        blanks,
        answer: r.answer,
      });
    });
    parts.push({ part: p, ordinal: ordinal(pi + 1), title: titles[String(p)] ?? "", marks });
  });

  return { parts, questions: out, totalMarks: out.reduce((a, q) => a + q.points, 0), settings: examSettings };
}

/** نسخة الطالب: بدون الإجابات الصحيحة. */
export function toPublic(exam: ExamFull): ExamPublic {
  return {
    parts: exam.parts,
    totalMarks: exam.totalMarks,
    settings: exam.settings,
    questions: exam.questions.map((q) => {
      const { answer, ...rest } = q;
      void answer;
      return rest;
    }),
  };
}

/** يحدد رقم القسم (موجود أو جديد) ويعيد عنوان القسم الجديد إن وُجد. */
export async function resolvePart(
  body: Record<string, unknown>,
): Promise<{ ok: true; part: number; newTitle?: string } | { ok: false; error: string }> {
  await ensureTables();
  const rows = await db.selectDistinct({ part: questions.part }).from(questions);
  const existing = rows.map((r) => r.part);

  if (body.part === "new") {
    const title = typeof body.partTitle === "string" ? body.partTitle.trim() : "";
    if (title.length < 2) return { ok: false, error: "اكتب عنوان القسم الجديد (مثل: اختر الإجابة الصحيحة)" };
    if (title.length > 200) return { ok: false, error: "عنوان القسم طويل جداً" };
    return { ok: true, part: (existing.length ? Math.max(...existing) : 0) + 1, newTitle: title };
  }
  const part = body.part;
  if (typeof part !== "number" || !existing.includes(part)) return { ok: false, error: "القسم غير موجود" };
  return { ok: true, part };
}
