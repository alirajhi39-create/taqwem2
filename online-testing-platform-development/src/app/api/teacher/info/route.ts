import { NextResponse } from "next/server";
import { ensureTables } from "@/db/ensure";
import { isTeacherAuthed } from "@/lib/auth";
import { sanitizeInfo } from "@/lib/exam";
import { parseExamId, saveExamInfo } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

/** حفظ بيانات الاختبار: المدرسة، المادة، الصف، المعلم، الشعب... */
export async function PUT(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  const examId = parseExamId((body as { examId?: unknown } | null)?.examId);
  if (!examId) return NextResponse.json({ error: "حدد الاختبار" }, { status: 400 });
  const parsed = sanitizeInfo(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await ensureTables();
    await saveExamInfo(examId, parsed.value);
    return NextResponse.json({ ok: true, info: parsed.value });
  } catch (err) {
    console.error("save info failed", err);
    return NextResponse.json({ error: "تعذّر حفظ البيانات" }, { status: 500 });
  }
}
