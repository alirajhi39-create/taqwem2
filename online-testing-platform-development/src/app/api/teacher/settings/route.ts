import { NextResponse } from "next/server";
import { ensureTables } from "@/db/ensure";
import { isTeacherAuthed } from "@/lib/auth";
import { saveExamSettings } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

/** إعدادات الاختبار: خلط الخيارات، إظهار الدرجة للطالب. */
export async function PUT(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  let body: { shuffleAnswers?: unknown; showScore?: unknown };
  try {
    body = (await req.json()) as { shuffleAnswers?: unknown; showScore?: unknown };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  const patch: { shuffleAnswers?: boolean; showScore?: boolean } = {};
  if (typeof body.shuffleAnswers === "boolean") patch.shuffleAnswers = body.shuffleAnswers;
  if (typeof body.showScore === "boolean") patch.showScore = body.showScore;
  try {
    await ensureTables();
    const settings = await saveExamSettings(patch);
    return NextResponse.json({ ok: true, settings });
  } catch (err) {
    console.error("save settings failed", err);
    return NextResponse.json({ error: "تعذّر حفظ الإعدادات" }, { status: 500 });
  }
}
