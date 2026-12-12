import { db } from "@/db";
import { ensureTables } from "@/db/ensure";
import { describeError } from "@/lib/errors";
import { withRetry } from "@/lib/exam-server";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await withRetry(async () => {
      await db.execute(sql`select 1`);
      await ensureTables();
    });
    return Response.json({ ok: true });
  } catch (err) {
    // نعرض سبب الفشل (بدون أسرار) لتسهيل ضبط الاتصال بـ Neon على Vercel
    return Response.json({ ok: false, detail: describeError(err) }, { status: 500 });
  }
}
