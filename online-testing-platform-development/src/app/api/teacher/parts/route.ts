import { NextResponse } from "next/server";
import { ensureTables } from "@/db/ensure";
import { isTeacherAuthed } from "@/lib/auth";
import { parseExamId, setPartTitle } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

/** تعديل عنوان قسم (السؤال الأول/الثاني...). */
export async function PUT(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  let body: { examId?: unknown; part?: unknown; title?: unknown };
  try {
    body = (await req.json()) as { examId?: unknown; part?: unknown; title?: unknown };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  const examId = parseExamId(body.examId);
  if (!examId) return NextResponse.json({ error: "حدد الاختبار" }, { status: 400 });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (typeof body.part !== "number" || !Number.isInteger(body.part) || title.length < 2 || title.length > 200) {
    return NextResponse.json({ error: "اكتب عنواناً صحيحاً للقسم" }, { status: 400 });
  }
  try {
    await ensureTables();
    await setPartTitle(examId, body.part, title);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("part title failed", err);
    return NextResponse.json({ error: "تعذّر الحفظ" }, { status: 500 });
  }
}
