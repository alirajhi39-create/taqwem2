import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
        <p className="text-lg font-extrabold text-slate-900">الصفحة أو الاختبار غير موجود</p>
        <p className="mt-2 text-sm leading-7 text-slate-500">تأكد من صحة الرابط الذي أعطاك إياه المعلم.</p>
        <Link href="/" className="mt-5 inline-block rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-teal-800">
          كل الاختبارات
        </Link>
      </div>
    </main>
  );
}
