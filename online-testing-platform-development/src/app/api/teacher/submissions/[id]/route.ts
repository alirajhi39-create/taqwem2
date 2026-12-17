import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { submissions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { normalizeName } from "@/lib/exam";
import { ExamNotFoundError, loadExamFull, parseExamId } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** تعديل اسم الطالب وشعبته في نتيجة مسجلة (الإجابات والدرجة لا تتغير). */
export async function PUT(req: Request, ctx: Ctx) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const id = parseExamId((await ctx.params).id);
  if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });

  let body: { name?: unknown; section?: unknown };
  try {
    body = (await req.json()) as { name?: unknown; section?: unknown };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? normalizeName(body.name) : "";
  if (name.length < 3 || name.length > 80) {
    return NextResponse.json({ error: "اكتب اسم الطالب بشكل صحيح (من 3 إلى 80 حرفاً)" }, { status: 400 });
  }
  const section = typeof body.section === "string" ? body.section.trim() : "";
  if (!section) return NextResponse.json({ error: "اختر الشعبة" }, { status: 400 });

  try {
    await ensureTables();
    const found = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1);
    const cur = found[0];
    if (!cur) return NextResponse.json({ error: "النتيجة غير موجودة" }, { status: 404 });

    // الشعبة يجب أن تكون من شعب الاختبار (أو تبقى كما هي إن كانت شعبة قديمة محذوفة)
    const exam = await loadExamFull(cur.examId);
    if (section !== cur.section && !exam.info.sections.includes(section)) {
      return NextResponse.json({ error: "الشعبة غير موجودة في هذا الاختبار" }, { status: 400 });
    }

    // منع التكرار: الاسم نفسه في الشعبة نفسها لنفس الاختبار
    const dup = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(
        and(
          eq(submissions.examId, cur.examId),
          eq(submissions.section, section),
          sql`lower(${submissions.studentName}) = lower(${name})`,
          ne(submissions.id, id),
        ),
      )
      .limit(1);
    if (dup.length > 0) {
      return NextResponse.json({ error: "يوجد طالب بنفس الاسم في هذه الشعبة. غيّر الاسم أو احذف النتيجة المكررة." }, { status: 409 });
    }

    await db.update(submissions).set({ studentName: name, section }).where(eq(submissions.id, id));
    return NextResponse.json({ ok: true, name, section });
  } catch (err) {
    if (err instanceof ExamNotFoundError) return NextResponse.json({ error: "الاختبار غير موجود" }, { status: 404 });
    console.error("update submission failed", err);
    return NextResponse.json({ error: "تعذّر حفظ التعديل" }, { status: 500 });
  }
}
