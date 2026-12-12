import Link from "next/link";
import { redirect } from "next/navigation";
import { BookIcon } from "@/components/SchoolHeader";
import { describeError } from "@/lib/errors";
import { listPublicExams, withRetry } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

function Message({ title, text, detail }: { title: string; text: string; detail?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
        <p className="text-lg font-extrabold text-slate-900">{title}</p>
        <p className="mt-2 text-sm leading-7 text-slate-500">{text}</p>
        {detail && (
          <p dir="ltr" className="mt-4 break-words rounded-lg bg-slate-100 p-2 text-start text-[11px] leading-5 text-slate-500">
            {detail}
          </p>
        )}
      </div>
    </main>
  );
}

export default async function HomePage() {
  let list: Awaited<ReturnType<typeof listPublicExams>> | undefined;
  let failure = "";
  try {
    list = await withRetry(() => listPublicExams());
  } catch (err) {
    console.error("list exams failed", err);
    failure = describeError(err);
  }

  if (!list) return <Message title="تعذّر تحميل الاختبارات" text="يرجى المحاولة بعد قليل أو إبلاغ المعلم." detail={failure} />;
  if (list.length === 0) return <Message title="لا توجد اختبارات متاحة حالياً" text="سيعلن معلمك عن رابط الاختبار عند فتحه." />;

  // اختبار واحد فقط: نفتحه مباشرة (يحافظ على الروابط القديمة)
  if (list.length === 1) redirect(`/e/${list[0].summary.slug}`);

  const head = list[0].info;
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="rounded-2xl border border-teal-800/20 bg-white px-5 py-5 text-center shadow-sm">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-teal-50">
          <BookIcon className="h-11 w-11" />
        </div>
        <p className="mt-2 text-xs font-semibold text-slate-500">
          {head.country} • {head.ministry}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-teal-900">{head.school}</h1>
        <p className="mt-1 text-sm text-slate-600">اختر الاختبار الذي تريد حله</p>
      </header>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {list.map(({ summary, info }) => (
          <Link
            key={summary.id}
            href={`/e/${summary.slug}`}
            className="group rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-teal-500"
          >
            <p className="text-xs font-bold text-teal-700">الصف {info.grade}</p>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900">{info.subject}</h2>
            <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500">{info.examTitle}</p>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>{summary.questions} سؤالاً</span>
              <span>المعلم: {info.teacher}</span>
            </div>
            <span className="mt-4 block rounded-xl bg-teal-700 py-2.5 text-center text-sm font-extrabold text-white transition group-hover:bg-teal-800">
              ابدأ الاختبار
            </span>
          </Link>
        ))}
      </div>

      <p className="mt-8 text-center text-xs">
        <Link href="/teacher" className="font-semibold text-teal-800 underline-offset-4 hover:underline">
          دخول المعلم
        </Link>
      </p>
    </main>
  );
}
