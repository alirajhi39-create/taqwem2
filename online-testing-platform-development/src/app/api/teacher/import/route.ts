import { NextResponse } from "next/server";
import { isTeacherAuthed } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import { ImportError, MAX_IMPORT_BYTES, parseUpload } from "@/lib/import-files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

/** يستقبل ملف Excel / Word / PDF ويعيد الأسئلة المقترحة للمعاينة (بدون حفظ). */
export async function POST(req: Request) {
  if (!(await isTeacherAuthed())) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "تعذّر قراءة الملف المرفوع" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "اختر ملفاً أولاً" }, { status: 400 });
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return NextResponse.json({ error: "حجم الملف كبير (الحد الأقصى 4 ميجابايت)" }, { status: 413 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await parseUpload(file.name, buffer);
    return NextResponse.json({ ok: true, fileName: file.name, ...result });
  } catch (err) {
    if (err instanceof ImportError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("import failed", err);
    return NextResponse.json(
      { error: "تعذّرت قراءة الملف. تأكد أنه غير تالف أو جرّب نموذج Excel الجاهز.", detail: describeError(err) },
      { status: 422 },
    );
  }
}
