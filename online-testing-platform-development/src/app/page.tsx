import ExamClient from "@/components/ExamClient";
import { loadExamFull, toPublic } from "@/lib/exam-server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let exam;
  try {
    exam = toPublic(await loadExamFull());
  } catch (err) {
    console.error("load exam failed", err);
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
          <p className="text-lg font-extrabold text-slate-900">تعذّر تحميل الاختبار</p>
          <p className="mt-2 text-sm text-slate-500">يرجى المحاولة بعد قليل أو إبلاغ المعلم.</p>
        </div>
      </main>
    );
  }

  if (exam.questions.length === 0) {
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
          <p className="text-lg font-extrabold text-slate-900">الاختبار غير متاح حالياً</p>
          <p className="mt-2 text-sm text-slate-500">لم يُضف المعلم أسئلة بعد. حاول لاحقاً.</p>
        </div>
      </main>
    );
  }

  return <ExamClient exam={exam} />;
}
