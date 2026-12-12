import { eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { exams, questions, settings, submissions } from "@/db/schema";
import { DEFAULT_PARTS, DEFAULT_QUESTIONS } from "@/lib/default-exam";
import { mergeInfo, mergeSettings } from "@/lib/exam";

const g = globalThis as typeof globalThis & { __examTablesReady?: Promise<void> };

async function run(): Promise<void> {
  // كل شيء داخل معاملة واحدة مع قفل استشاري: يمنع تعارض النسخ المتزامنة في Vercel عند أول تشغيل
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(918273)`);

    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS submissions (
        id serial PRIMARY KEY,
        student_name text NOT NULL,
        section text NOT NULL,
        answers jsonb NOT NULL,
        duration_seconds integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS settings (
        key text PRIMARY KEY,
        value jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS questions (
        id serial PRIMARY KEY,
        part integer NOT NULL,
        position integer NOT NULL DEFAULT 0,
        kind text NOT NULL,
        text text NOT NULL,
        options jsonb NOT NULL DEFAULT '[]'::jsonb,
        answer jsonb NOT NULL,
        topic text NOT NULL DEFAULT '',
        points integer NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS exams (
        id serial PRIMARY KEY,
        slug text NOT NULL UNIQUE,
        info jsonb NOT NULL,
        settings jsonb NOT NULL DEFAULT '{}'::jsonb,
        part_titles jsonb NOT NULL DEFAULT '{}'::jsonb,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    // ترحيل: ربط الأسئلة والنتائج باختبار
    await tx.execute(sql`ALTER TABLE questions ADD COLUMN IF NOT EXISTS exam_id integer`);
    await tx.execute(sql`ALTER TABLE submissions ADD COLUMN IF NOT EXISTS exam_id integer`);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS questions_exam_idx ON questions (exam_id)`);
    await tx.execute(sql`CREATE INDEX IF NOT EXISTS submissions_exam_idx ON submissions (exam_id)`);

    const first = await tx.select({ id: exams.id }).from(exams).orderBy(exams.id).limit(1);

    if (first.length > 0) {
      // أي صفوف بلا اختبار (من نسخة قديمة) تُنسب لأول اختبار
      await tx.update(questions).set({ examId: first[0].id }).where(isNull(questions.examId));
      await tx.update(submissions).set({ examId: first[0].id }).where(isNull(submissions.examId));
      return;
    }

    // ───── أول تشغيل بعد الترقية (أو تثبيت جديد): ننشئ الاختبار الافتراضي ─────
    const legacy = async (key: string) =>
      (await tx.select().from(settings).where(eq(settings.key, key)).limit(1))[0]?.value as Record<string, unknown> | undefined;

    const seeded = await legacy("questions_seeded");
    const info = mergeInfo((await legacy("exam_info")) as never);
    const opts = mergeSettings((await legacy("exam_options")) as never);
    const legacyTitles = ((await legacy("parts")) as { titles?: Record<string, string> } | undefined)?.titles;

    const titles: Record<string, string> = legacyTitles ?? {};
    if (!seeded) for (const p of DEFAULT_PARTS) titles[String(p.no)] = p.title;

    const [row] = await tx
      .insert(exams)
      .values({ slug: "main", info, settings: opts, partTitles: titles })
      .returning({ id: exams.id });

    await tx.update(questions).set({ examId: row.id }).where(isNull(questions.examId));
    await tx.update(submissions).set({ examId: row.id }).where(isNull(submissions.examId));

    if (!seeded) {
      // إن كان المعلم قد عدّل الإجابات النموذجية في نسخة قديمة جداً نحافظ عليها
      const override = (await legacy("answer_key")) ?? {};
      await tx
        .insert(questions)
        .values(
          DEFAULT_QUESTIONS.map((q) => {
            const o = override[String(q.id)];
            return {
              id: q.id,
              examId: row.id,
              part: q.part,
              position: q.position,
              kind: q.kind,
              text: q.text,
              options: q.options,
              answer: typeof o === "number" && Number.isInteger(o) ? o : q.answer,
              topic: q.topic,
              points: q.points,
            };
          }),
        )
        .onConflictDoNothing();
      await tx.execute(
        sql`select setval(pg_get_serial_sequence('questions','id'), (select coalesce(max(id), 1) from questions))`,
      );
      await tx.insert(settings).values({ key: "questions_seeded", value: { v: 1 } }).onConflictDoNothing();
    }
  });
}

/**
 * ينشئ الجداول تلقائياً ويرحّل البيانات القديمة (مرة واحدة)، فلا حاجة لأي أمر ترحيل
 * عند النشر على Vercel مع قاعدة Neon: يكفي ضبط DATABASE_URL.
 */
export function ensureTables(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    return Promise.reject(
      new Error("متغير DATABASE_URL غير مضبوط. أضفه في Vercel ← Settings ← Environment Variables ثم أعد النشر (Redeploy)."),
    );
  }
  if (!g.__examTablesReady) {
    g.__examTablesReady = run().catch((err) => {
      g.__examTablesReady = undefined;
      throw err;
    });
  }
  return g.__examTablesReady;
}
