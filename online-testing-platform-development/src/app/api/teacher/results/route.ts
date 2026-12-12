import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { submissions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import {
  ExamNotFoundError,
  firstExamId,
  listExamSummaries,
  loadExamFull,
  parseExamId,
  withRetry,
} from "@/lib/exam-server";

export const dynamic = "force-dynamic";

const unauthorized = () => NextResponse.json({ error: "غير مصرح" }, { status: 401 });

/** نتائج اختبار واحد (?exam=ID) مع قائمة كل الاختبارات. */
export async function GET(req: Request) {
  if (!(await isTeacherAuthed())) return unauthorized();

  try {
    await ensureTables();
    const exams = await withRetry(() => listExamSummaries());
    const wanted = parseExamId(new URL(req.url).searchParams.get("exam"));
    const examId = wanted && exams.some((e) => e.id === wanted) ? wanted : await firstExamId();

    const exam = await loadExamFull(examId);
    const rows = await withRetry(() =>
      db.select().from(submissions).where(eq(submissions.examId, examId)).orderBy(desc(submissions.createdAt)),
    );

    return NextResponse.json(
      {
        exam,
        exams,
        submissions: rows.map((r) => ({
          id: r.id,
          name: r.studentName,
          section: r.section,
          answers: r.answers,
          durationSeconds: r.durationSeconds,
          createdAt: r.createdAt.toISOString(),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof ExamNotFoundError) return NextResponse.json({ error: "لا توجد اختبارات" }, { status: 404 });
    console.error("results failed", err);
    return NextResponse.json({ error: "تعذّر تحميل النتائج", detail: describeError(err) }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await isTeacherAuthed())) return unauthorized();

  const url = new URL(req.url);
  try {
    await ensureTables();
    if (url.searchParams.get("all") === "1") {
      const examId = parseExamId(url.searchParams.get("exam"));
      if (!examId) return NextResponse.json({ error: "حدد الاختبار" }, { status: 400 });
      await db.delete(submissions).where(eq(submissions.examId, examId));
      return NextResponse.json({ ok: true });
    }
    const id = parseExamId(url.searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
    await db.delete(submissions).where(and(eq(submissions.id, id)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete failed", err);
    return NextResponse.json({ error: "تعذّر الحذف" }, { status: 500 });
  }
}
