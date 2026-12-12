import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cache } from "react";
import ExamClient from "@/components/ExamClient";
import { describeError } from "@/lib/errors";
import { ExamNotFoundError, loadExamFullBySlug, toPublic } from "@/lib/exam-server";
import type { ExamFull } from "@/lib/exam";

export const dynamic = "force-dynamic";

const getExam = cache(async (slug: string): Promise<{ exam?: ExamFull; err?: unknown }> => {
  try {
    return { exam: await loadExamFullBySlug(slug) };
  } catch (err) {
    return { err };
  }
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { exam } = await getExam(slug);
  return exam ? { title: `${exam.info.examTitle} | ${exam.info.school}` } : { title: "اختبار إلكتروني" };
}

function Card({ title, text, detail }: { title: string; text: string; detail?: string }) {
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
        <Link href="/" className="mt-5 inline-block text-sm font-bold text-teal-800 underline-offset-4 hover:underline">
          كل الاختبارات
        </Link>
      </div>
    </main>
  );
}

export default async function ExamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { exam, err } = await getExam(slug);

  if (!exam) {
    if (err instanceof ExamNotFoundError) notFound();
    console.error("load exam failed", err);
    return <Card title="تعذّر تحميل الاختبار" text="يرجى المحاولة بعد قليل أو إبلاغ المعلم." detail={describeError(err)} />;
  }
  if (!exam.isActive) {
    return <Card title="هذا الاختبار مغلق حالياً" text="أغلق المعلم هذا الاختبار ولا يستقبل إجابات الآن." />;
  }
  if (exam.questions.length === 0) {
    return <Card title="الاختبار غير متاح حالياً" text="لم يُضف المعلم أسئلة بعد. حاول لاحقاً." />;
  }
  return <ExamClient exam={toPublic(exam)} />;
}
