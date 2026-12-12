import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { questions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { parseExamId, setPartTitle } from "@/lib/exam-server";
import { parseQuestionInput } from "@/lib/question-input";

export const dynamic = "force-dynamic";

type Group = { part?: unknown; title?: unknown; questions?: unknown };

/** إضافة عدة أسئلة دفعة واحدة (من نافذة الاستيراد بعد مراجعة المعلم). */
export async function POST(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  let body: { examId?: unknown; groups?: unknown };
  try {
    body = (await req.json()) as { examId?: unknown; groups?: unknown };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
  const examId = parseExamId(body.examId);
  if (!examId) return NextResponse.json({ error: "حدد الاختبار" }, { status: 400 });
  const groups = Array.isArray(body.groups) ? (body.groups as Group[]) : [];
  const total = groups.reduce((a, g) => a + (Array.isArray(g.questions) ? g.questions.length : 0), 0);
  if (groups.length === 0 || total === 0) return NextResponse.json({ error: "لا توجد أسئلة للاستيراد" }, { status: 400 });
  if (groups.length > 40 || total > 300) return NextResponse.json({ error: "عدد الأسئلة كبير (الحد 300 سؤال)" }, { status: 400 });

  try {
    await ensureTables();
    const rows = await db.select({ part: questions.part, position: questions.position }).from(questions).where(eq(questions.examId, examId));
    const existing = new Set(rows.map((r) => r.part));
    const maxPos: Record<number, number> = {};
    for (const r of rows) maxPos[r.part] = Math.max(maxPos[r.part] ?? 0, r.position);
    let nextPart = (rows.length ? Math.max(...rows.map((r) => r.part)) : 0) + 1;

    const errors: string[] = [];
    const inserts: (typeof questions.$inferInsert)[] = [];
    const titles: Record<number, string> = {};

    groups.forEach((g, gi) => {
      let partNo: number;
      if (g.part === "new") {
        const title = typeof g.title === "string" ? g.title.trim() : "";
        if (title.length < 2 || title.length > 200) {
          errors.push(`عنوان القسم في المجموعة ${gi + 1} غير صالح`);
          return;
        }
        partNo = nextPart++;
        titles[partNo] = title;
      } else if (typeof g.part === "number" && existing.has(g.part)) {
        partNo = g.part;
      } else {
        errors.push(`القسم في المجموعة ${gi + 1} غير موجود`);
        return;
      }
      let pos = maxPos[partNo] ?? 0;
      (Array.isArray(g.questions) ? g.questions : []).forEach((q, qi) => {
        const parsed = parseQuestionInput(q);
        if (!parsed.ok) {
          errors.push(`السؤال ${qi + 1} في المجموعة ${gi + 1}: ${parsed.error}`);
          return;
        }
        const v = parsed.value;
        inserts.push({ examId, part: partNo, position: ++pos, kind: v.kind, text: v.text, options: v.options, answer: v.answer, topic: v.topic, points: v.points });
      });
    });

    if (errors.length > 0) return NextResponse.json({ error: errors.slice(0, 4).join(" • ") }, { status: 400 });

    await db.insert(questions).values(inserts);
    for (const [part, title] of Object.entries(titles)) await setPartTitle(examId, Number(part), title);
    return NextResponse.json({ ok: true, count: inserts.length });
  } catch (err) {
    console.error("bulk insert failed", err);
    return NextResponse.json({ error: "تعذّر حفظ الأسئلة المستوردة" }, { status: 500 });
  }
}
