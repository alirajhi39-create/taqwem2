import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { questions, settings } from "@/db/schema";
import { DEFAULT_PARTS, DEFAULT_QUESTIONS } from "@/lib/default-exam";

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

    // تهيئة الأسئلة الأولية مرة واحدة فقط
    const flag = await tx.select().from(settings).where(eq(settings.key, "questions_seeded")).limit(1);
    if (flag.length > 0) return;

    // إن كان المعلم قد عدّل الإجابات النموذجية في النسخة السابقة نحافظ عليها
    const keyRow = await tx.select().from(settings).where(eq(settings.key, "answer_key")).limit(1);
    const override = (keyRow[0]?.value ?? {}) as Record<string, unknown>;

    await tx
      .insert(questions)
      .values(
        DEFAULT_QUESTIONS.map((q) => {
          const o = override[String(q.id)];
          return {
            id: q.id,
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

    const titles: Record<string, string> = {};
    for (const p of DEFAULT_PARTS) titles[String(p.no)] = p.title;
    await tx.insert(settings).values({ key: "parts", value: { titles } }).onConflictDoNothing();
    await tx.insert(settings).values({ key: "questions_seeded", value: { v: 1 } }).onConflictDoNothing();
  });
}

/**
 * ينشئ الجداول تلقائياً إن لم تكن موجودة ويُدخل الأسئلة الأولية مرة واحدة،
 * فلا حاجة لتشغيل أي أمر ترحيل عند النشر على Vercel مع قاعدة Neon: يكفي ضبط DATABASE_URL.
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
