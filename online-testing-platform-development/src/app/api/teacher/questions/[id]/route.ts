import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { questions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { resolvePart, setPartTitle } from "@/lib/exam-server";
import { parseQuestionInput } from "@/lib/question-input";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function getId(ctx: Ctx): Promise<number | null> {
  const { id } = await ctx.params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PUT(req: Request, ctx: Ctx) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const id = await getId(ctx);
  if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  try {
    await ensureTables();
    const current = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
    if (current.length === 0) return NextResponse.json({ error: "السؤال غير موجود" }, { status: 404 });
    const cur = current[0];

    // ───── تحريك السؤال للأعلى/الأسفل داخل قسمه ─────
    if (body.move === "up" || body.move === "down") {
      const siblings = await db
        .select({ id: questions.id })
        .from(questions)
        .where(and(eq(questions.examId, cur.examId), eq(questions.part, cur.part)))
        .orderBy(asc(questions.position), asc(questions.id));
      const ids = siblings.map((s) => s.id);
      const i = ids.indexOf(id);
      const j = body.move === "up" ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < ids.length) {
        [ids[i], ids[j]] = [ids[j], ids[i]];
        await db.transaction(async (tx) => {
          for (let k = 0; k < ids.length; k++) {
            await tx.update(questions).set({ position: k + 1 }).where(eq(questions.id, ids[k]));
          }
        });
      }
      return NextResponse.json({ ok: true });
    }

    // ───── تعديل محتوى السؤال ─────
    const parsed = parseQuestionInput(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const target = await resolvePart(cur.examId, body);
    if (!target.ok) return NextResponse.json({ error: target.error }, { status: 400 });

    let position = cur.position;
    if (target.part !== cur.part) {
      const last = await db
        .select({ position: questions.position })
        .from(questions)
        .where(and(eq(questions.examId, cur.examId), eq(questions.part, target.part)))
        .orderBy(desc(questions.position))
        .limit(1);
      position = (last[0]?.position ?? 0) + 1;
    }

    const v = parsed.value;
    await db
      .update(questions)
      .set({
        part: target.part,
        position,
        kind: v.kind,
        text: v.text,
        options: v.options,
        answer: v.answer,
        topic: v.topic,
        points: v.points,
      })
      .where(eq(questions.id, id));

    if (target.newTitle) await setPartTitle(cur.examId, target.part, target.newTitle);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("update question failed", err);
    return NextResponse.json({ error: "تعذّر تحديث السؤال" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const id = await getId(ctx);
  if (!id) return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
  try {
    await ensureTables();
    await db.delete(questions).where(eq(questions.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete question failed", err);
    return NextResponse.json({ error: "تعذّر حذف السؤال" }, { status: 500 });
  }
}
