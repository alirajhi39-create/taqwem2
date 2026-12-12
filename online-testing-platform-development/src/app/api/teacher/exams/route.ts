import { NextResponse } from "next/server";
import { isTeacherAuthed } from "@/lib/auth";
import { createExam, parseExamId } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

/** إنشاء اختبار جديد (مادة جديدة): فارغ أو بنسخ أسئلة اختبار موجود. */
export async function POST(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  let b: { subject?: unknown; grade?: unknown; title?: unknown; baseId?: unknown; copyQuestions?: unknown };
  try {
    b = (await req.json()) as typeof b;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const subject = text(b.subject, 80);
  if (subject.length < 2) return NextResponse.json({ error: "اكتب اسم المادة" }, { status: 400 });

  try {
    const id = await createExam({
      subject,
      grade: text(b.grade, 60),
      title: text(b.title, 160),
      baseId: parseExamId(b.baseId),
      copyQuestions: b.copyQuestions === true,
    });
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("create exam failed", err);
    return NextResponse.json({ error: "تعذّر إنشاء الاختبار" }, { status: 500 });
  }
}
