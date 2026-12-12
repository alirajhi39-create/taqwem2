import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { submissions } from "@/db/schema";
import { scoreSubmission } from "@/lib/analysis";
import { SECTIONS, normalizeName, type Answers, type StudentResult } from "@/lib/exam";
import { loadExamFull, withRetry } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const b = body as { name?: unknown; section?: unknown; answers?: unknown; durationSeconds?: unknown };

  const name = typeof b.name === "string" ? normalizeName(b.name) : "";
  if (name.length < 3 || name.length > 80) {
    return NextResponse.json({ error: "يرجى كتابة اسم الطالب بشكل صحيح" }, { status: 400 });
  }

  const section = typeof b.section === "string" ? b.section : "";
  if (!(SECTIONS as readonly string[]).includes(section)) {
    return NextResponse.json({ error: "يرجى اختيار الشعبة (أ أو ب)" }, { status: 400 });
  }

  try {
    const exam = await loadExamFull();
    if (exam.questions.length === 0) {
      return NextResponse.json({ error: "لا توجد أسئلة في الاختبار حالياً" }, { status: 400 });
    }

    // تنظيف الإجابات: نقبل فقط أسئلة موجودة وقيماً ضمن النطاق المسموح.
    const rawAnswers = (b.answers && typeof b.answers === "object" ? b.answers : {}) as Record<string, unknown>;
    const answers: Answers = {};
    for (const q of exam.questions) {
      const v = rawAnswers[String(q.id)];
      if (q.kind === "blanks") {
        if (Array.isArray(v) && v.length === q.blanks) {
          const words = v.map((w) => (typeof w === "string" && q.options.includes(w) ? w : null));
          if (words.every((w) => w !== null)) answers[String(q.id)] = words;
        }
      } else if (typeof v === "number" && Number.isInteger(v)) {
        const max = q.kind === "tf" ? 1 : q.options.length - 1;
        if (v >= 0 && v <= max) answers[String(q.id)] = v;
      }
    }

    // لا يُقبل الاختبار إلا إذا أُجيب عن جميع الأسئلة
    const missing = exam.questions.length - Object.keys(answers).length;
    if (missing > 0) {
      return NextResponse.json(
        { error: `يجب الإجابة عن جميع الأسئلة قبل الإرسال (المتبقي ${missing})` },
        { status: 400 },
      );
    }

    const duration =
      typeof b.durationSeconds === "number" && Number.isFinite(b.durationSeconds)
        ? Math.max(0, Math.min(Math.round(b.durationSeconds), 6 * 60 * 60))
        : 0;

    const existing = await withRetry(() =>
      db
        .select({ id: submissions.id })
        .from(submissions)
        .where(and(eq(submissions.section, section), sql`lower(${submissions.studentName}) = lower(${name})`))
        .limit(1),
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "تم استلام اختبار بهذا الاسم في هذه الشعبة مسبقاً. إن كان هناك خطأ فاطلب من المعلم حذف النتيجة السابقة." },
        { status: 409 },
      );
    }

    await db.insert(submissions).values({ studentName: name, section, answers, durationSeconds: duration });

    // درجة الطالب (إن سمح المعلم بإظهارها)
    let result: StudentResult | undefined;
    if (exam.settings.showScore) {
      const scored = scoreSubmission(
        { id: 0, name, section, answers, durationSeconds: duration, createdAt: new Date().toISOString() },
        exam,
      );
      result = {
        score: scored.total,
        total: exam.totalMarks,
        percent: Math.round(scored.percent),
        parts: exam.parts.map((p) => ({ ordinal: p.ordinal, earned: scored.partEarned[p.part] ?? 0, max: p.marks })),
      };
    }
    return NextResponse.json({ ok: true, answered: Object.keys(answers).length, result });
  } catch (err) {
    console.error("submit failed", err);
    return NextResponse.json({ error: "تعذّر حفظ الإجابات، حاول مرة أخرى" }, { status: 500 });
  }
}
