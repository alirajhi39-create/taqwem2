import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { submissions } from "@/db/schema";
import { isTeacherAuthed } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import { loadExamFull, withRetry } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

const unauthorized = () => NextResponse.json({ error: "غير مصرح" }, { status: 401 });

export async function GET() {
  if (!(await isTeacherAuthed())) return unauthorized();

  try {
    await ensureTables();
    const rows = await withRetry(() => db.select().from(submissions).orderBy(desc(submissions.createdAt)));
    const exam = await loadExamFull();

    return NextResponse.json(
      {
        exam,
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
      await db.delete(submissions);
      return NextResponse.json({ ok: true });
    }
    const id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "معرّف غير صالح" }, { status: 400 });
    }
    await db.delete(submissions).where(eq(submissions.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete failed", err);
    return NextResponse.json({ error: "تعذّر الحذف" }, { status: 500 });
  }
}
