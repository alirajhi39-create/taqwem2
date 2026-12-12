/** يحوّل أي خطأ إلى نص قصير مفيد للتشخيص بدون كشف أي أسرار (روابط الاتصال تُخفى). */
export function describeError(err: unknown): string {
  const e = err as { message?: unknown; code?: unknown; cause?: unknown } | null | undefined;
  // Drizzle يغلّف أخطاء Postgres؛ الخطأ الأصلي داخل cause
  const cause = (e?.cause ?? null) as { message?: unknown; code?: unknown } | null;
  const src = cause && typeof cause.message === "string" ? cause : e;
  let msg = typeof src?.message === "string" ? src.message : String(err);
  const code = typeof src?.code === "string" ? src.code : "";
  msg = msg
    .split("\n")[0]
    .replace(/postgres(ql)?:\/\/\S+/gi, "[رابط قاعدة البيانات]")
    .slice(0, 300);
  return (code ? `[${code}] ` : "") + msg;
}
