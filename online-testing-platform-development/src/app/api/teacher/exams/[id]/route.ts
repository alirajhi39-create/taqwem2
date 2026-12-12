import { NextResponse } from "next/server";
import { isTeacherAuthed } from "@/lib/auth";
import { deleteExam, parseExamId, updateExamMeta } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** تعديل رابط الاختبار (slug) أو تفعيله/إيقافه. */
export async function PUT(req: Request, ctx: Ctx) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const id = parseExamId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
  let b: { slug?: unknown; isActive?: unknown };
  try {
    b = (await req.json()) as typeof b;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  try {
    const r = await updateExamMeta(id, {
      slug: typeof b.slug === "string" ? b.slug : undefined,
      isActive: typeof b.isActive === "boolean" ? b.isActive : undefined,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("update exam failed", err);
    return NextResponse.json({ error: "تعذّر الحفظ" }, { status: 500 });
  }
}

/** حذف اختبار مع أسئلته ونتائجه. */
export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const id = parseExamId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
  try {
    const r = await deleteExam(id);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete exam failed", err);
    return NextResponse.json({ error: "تعذّر حذف الاختبار" }, { status: 500 });
  }
}
