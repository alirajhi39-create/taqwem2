import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { parseExamId, resolvePart, setPartTitle } from "@/lib/exam-server";
import { parseQuestionInput } from "@/lib/question-input";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const examId = parseExamId(body.examId);
  if (!examId) return NextResponse.json({ error: "حدد الاختبار" }, { status: 400 });

  const parsed = parseQuestionInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const target = await resolvePart(examId, body);
    if (!target.ok) return NextResponse.json({ error: target.error }, { status: 400 });

    const last = await db
      .select({ position: questions.position })
      .from(questions)
      .where(and(eq(questions.examId, examId), eq(questions.part, target.part)))
      .orderBy(desc(questions.position))
      .limit(1);
    const position = (last[0]?.position ?? 0) + 1;

    const v = parsed.value;
    const inserted = await db
      .insert(questions)
      .values({
        examId,
        part: target.part,
        position,
        kind: v.kind,
        text: v.text,
        options: v.options,
        answer: v.answer,
        topic: v.topic,
        points: v.points,
      })
      .returning({ id: questions.id });

    if (target.newTitle) await setPartTitle(examId, target.part, target.newTitle);
    return NextResponse.json({ ok: true, id: inserted[0]?.id });
  } catch (err) {
    console.error("create question failed", err);
    return NextResponse.json({ error: "تعذّر حفظ السؤال" }, { status: 500 });
  }
}
