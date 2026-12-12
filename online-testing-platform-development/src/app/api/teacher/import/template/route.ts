import { isTeacherAuthed } from "@/lib/auth";
import { buildTemplate } from "@/lib/import-files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** تنزيل نموذج Excel جاهز لتعبئة الأسئلة. */
export async function GET() {
  if (!(await isTeacherAuthed())) return new Response("غير مصرح", { status: 401 });
  const buf = buildTemplate();
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=\"questions-template.xlsx\"; filename*=UTF-8''%D9%86%D9%85%D9%88%D8%B0%D8%AC-%D8%A7%D9%84%D8%A3%D8%B3%D8%A6%D9%84%D8%A9.xlsx",
      "Cache-Control": "no-store",
    },
  });
}
