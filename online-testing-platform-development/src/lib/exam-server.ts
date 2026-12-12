import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { exams, questions, submissions } from "@/db/schema";
import {
  DEFAULT_INFO,
  DEFAULT_SETTINGS,
  SLUG_RE,
  blankCount,
  mergeInfo,
  mergeSettings,
  ordinal,
  randomSlug,
  type ExamFull,
  type ExamInfo,
  type ExamPublic,
  type ExamSettings,
  type ExamSummary,
  type FullQuestion,
  type Part,
  type QuestionKind,
} from "@/lib/exam";

export class ExamNotFoundError extends Error {
  constructor() {
    super("الاختبار غير موجود");
  }
}

type ExamRow = typeof exams.$inferSelect;

/** يعيد المحاولة مرة واحدة: يعالج انقطاع الاتصال الخامل مع Neon وبدء تشغيل القاعدة بعد السكون. */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ExamNotFoundError) throw err;
    console.error("db operation failed, retrying once:", err instanceof Error ? err.message : err);
    await new Promise((r) => setTimeout(r, 800));
    return await fn();
  }
}

// ───────────────────────── قراءة الاختبارات ─────────────────────────

async function assemble(row: ExamRow): Promise<ExamFull> {
  const rows = await db
    .select()
    .from(questions)
    .where(eq(questions.examId, row.id))
    .orderBy(asc(questions.part), asc(questions.position), asc(questions.id));
  const titles = row.partTitles ?? {};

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

  return {
    id: row.id,
    slug: row.slug,
    isActive: row.isActive,
    parts,
    questions: out,
    totalMarks: out.reduce((a, q) => a + q.points, 0),
    settings: mergeSettings(row.settings),
    info: mergeInfo(row.info),
  };
}

async function rowById(id: number): Promise<ExamRow | null> {
  const r = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
  return r[0] ?? null;
}

/** يحمّل اختباراً كاملاً (مع الإجابات الصحيحة) — للخادم ولوحة المعلم فقط. */
export function loadExamFull(examId: number): Promise<ExamFull> {
  return withRetry(async () => {
    await ensureTables();
    const row = await rowById(examId);
    if (!row) throw new ExamNotFoundError();
    return assemble(row);
  });
}

export function loadExamFullBySlug(slug: string): Promise<ExamFull> {
  return withRetry(async () => {
    await ensureTables();
    const r = await db.select().from(exams).where(eq(exams.slug, slug)).limit(1);
    if (!r[0]) throw new ExamNotFoundError();
    return assemble(r[0]);
  });
}

/** أول اختبار (الافتراضي عند عدم تحديد اختبار). */
export async function firstExamId(): Promise<number> {
  await ensureTables();
  const r = await db.select({ id: exams.id }).from(exams).orderBy(asc(exams.id)).limit(1);
  if (!r[0]) throw new ExamNotFoundError();
  return r[0].id;
}

export async function listExamSummaries(): Promise<ExamSummary[]> {
  await ensureTables();
  const rows = await db.select().from(exams).orderBy(asc(exams.id));
  const qc = await db.select({ id: questions.examId, n: count() }).from(questions).groupBy(questions.examId);
  const sc = await db.select({ id: submissions.examId, n: count() }).from(submissions).groupBy(submissions.examId);
  const qMap = new Map(qc.map((r) => [r.id, Number(r.n)]));
  const sMap = new Map(sc.map((r) => [r.id, Number(r.n)]));
  return rows.map((r) => {
    const info = mergeInfo(r.info);
    return {
      id: r.id,
      slug: r.slug,
      title: info.examTitle,
      subject: info.subject,
      grade: info.grade,
      isActive: r.isActive,
      questions: qMap.get(r.id) ?? 0,
      submissions: sMap.get(r.id) ?? 0,
    };
  });
}

/** الاختبارات المفعّلة لعرضها للطلاب في الصفحة الرئيسية. */
export async function listPublicExams(): Promise<{ summary: ExamSummary; info: ExamInfo }[]> {
  await ensureTables();
  const [all, rows] = await Promise.all([
    listExamSummaries(),
    db.select().from(exams).where(eq(exams.isActive, true)).orderBy(asc(exams.id)),
  ]);
  const byId = new Map(all.map((s) => [s.id, s]));
  return rows
    .map((r) => ({ summary: byId.get(r.id)!, info: mergeInfo(r.info) }))
    .filter((x) => x.summary && x.summary.questions > 0);
}

/** نسخة الطالب: بدون الإجابات الصحيحة. */
export function toPublic(exam: ExamFull): ExamPublic {
  return {
    id: exam.id,
    slug: exam.slug,
    parts: exam.parts,
    totalMarks: exam.totalMarks,
    settings: exam.settings,
    info: exam.info,
    questions: exam.questions.map((q) => {
      const { answer, ...rest } = q;
      void answer;
      return rest;
    }),
  };
}

// ───────────────────────── كتابة ─────────────────────────

export async function saveExamInfo(examId: number, info: ExamInfo): Promise<void> {
  await db.update(exams).set({ info }).where(eq(exams.id, examId));
}

export async function saveExamSettings(examId: number, patch: Partial<ExamSettings>): Promise<ExamSettings> {
  const row = await rowById(examId);
  if (!row) throw new ExamNotFoundError();
  const next = { ...mergeSettings(row.settings), ...patch };
  await db.update(exams).set({ settings: next }).where(eq(exams.id, examId));
  return next;
}

export async function setPartTitle(examId: number, part: number, title: string): Promise<void> {
  const row = await rowById(examId);
  if (!row) throw new ExamNotFoundError();
  const titles = { ...(row.partTitles ?? {}), [String(part)]: title };
  await db.update(exams).set({ partTitles: titles }).where(eq(exams.id, examId));
}

/** تغيير رابط الاختبار أو تفعيله/إيقافه. */
export async function updateExamMeta(
  examId: number,
  patch: { slug?: string; isActive?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const set: Partial<typeof exams.$inferInsert> = {};
  if (typeof patch.isActive === "boolean") set.isActive = patch.isActive;
  if (typeof patch.slug === "string") {
    const slug = patch.slug.trim().toLowerCase();
    if (!SLUG_RE.test(slug)) return { ok: false, error: "الرابط يجب أن يتكون من 3 إلى 40 حرفاً: أحرف إنجليزية صغيرة وأرقام وشرطة (-)" };
    const clash = await db.select({ id: exams.id }).from(exams).where(eq(exams.slug, slug)).limit(1);
    if (clash[0] && clash[0].id !== examId) return { ok: false, error: "هذا الرابط مستخدم لاختبار آخر" };
    set.slug = slug;
  }
  if (Object.keys(set).length > 0) await db.update(exams).set(set).where(eq(exams.id, examId));
  return { ok: true };
}

async function uniqueSlug(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const s = randomSlug();
    const r = await db.select({ id: exams.id }).from(exams).where(eq(exams.slug, s)).limit(1);
    if (r.length === 0) return s;
  }
  return `${randomSlug()}${Date.now().toString(36).slice(-3)}`;
}

/** ينشئ اختباراً جديداً: فارغاً أو بنسخ أسئلة اختبار موجود. البيانات العامة (المدرسة والمعلم والشعب) تُؤخذ من اختبار مرجعي. */
export async function createExam(input: {
  subject: string;
  grade: string;
  title: string;
  baseId: number | null; // اختبار نأخذ منه بيانات المدرسة/المعلم/الشعب
  copyQuestions: boolean;
}): Promise<number> {
  await ensureTables();
  const baseRow = input.baseId ? await rowById(input.baseId) : null;
  const base = baseRow ? mergeInfo(baseRow.info) : DEFAULT_INFO;
  const info: ExamInfo = {
    ...base,
    subject: input.subject,
    grade: input.grade || base.grade,
    examTitle: input.title || `اختبار ${input.subject} ${input.grade || base.grade}`.trim(),
  };
  const slug = await uniqueSlug();
  const settingsValue = baseRow ? mergeSettings(baseRow.settings) : DEFAULT_SETTINGS;

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(exams)
      .values({
        slug,
        info,
        settings: settingsValue,
        partTitles: input.copyQuestions && baseRow ? (baseRow.partTitles ?? {}) : {},
      })
      .returning({ id: exams.id });
    if (input.copyQuestions && baseRow) {
      const src = await tx.select().from(questions).where(eq(questions.examId, baseRow.id));
      if (src.length > 0) {
        await tx.insert(questions).values(
          src.map((q) => ({
            examId: row.id,
            part: q.part,
            position: q.position,
            kind: q.kind,
            text: q.text,
            options: q.options,
            answer: q.answer,
            topic: q.topic,
            points: q.points,
          })),
        );
      }
    }
    return row.id;
  });
}

/** يحذف الاختبار مع أسئلته ونتائجه نهائياً (لا يُسمح بحذف آخر اختبار). */
export async function deleteExam(examId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  await ensureTables();
  const all = await db.select({ id: exams.id }).from(exams);
  if (!all.some((e) => e.id === examId)) return { ok: false, error: "الاختبار غير موجود" };
  if (all.length <= 1) return { ok: false, error: "لا يمكن حذف آخر اختبار. أنشئ اختباراً آخر أولاً." };
  await db.transaction(async (tx) => {
    await tx.delete(submissions).where(eq(submissions.examId, examId));
    await tx.delete(questions).where(eq(questions.examId, examId));
    await tx.delete(exams).where(eq(exams.id, examId));
  });
  return { ok: true };
}

/** يحدد رقم القسم (موجود أو جديد) ويعيد عنوان القسم الجديد إن وُجد. */
export async function resolvePart(
  examId: number,
  body: Record<string, unknown>,
): Promise<{ ok: true; part: number; newTitle?: string } | { ok: false; error: string }> {
  await ensureTables();
  const rows = await db.selectDistinct({ part: questions.part }).from(questions).where(eq(questions.examId, examId));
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

/** يتحقق أن الأرقام المعطاة معرّفات اختبارات صحيحة. */
export function parseExamId(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

export { and, desc, inArray };
