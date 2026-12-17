"use client";

import { formatDuration, type Scored } from "@/lib/analysis";
import { answerLabel, correctLabel, type ExamFull } from "@/lib/exam";
import { Frac, GradeBadge, fmtDate } from "./ui";

export default function StudentModal({
  s,
  exam,
  onClose,
  onPrint,
  onEdit,
}: {
  s: Scored;
  exam: ExamFull;
  onClose: () => void;
  onPrint: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="fade-up flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-teal-800 px-5 py-4 text-white">
          <div>
            <h2 className="text-lg font-extrabold">{s.name}</h2>
            <p className="mt-0.5 text-xs text-teal-100">
              شعبة {s.section} • الزمن {formatDuration(s.durationSeconds)} • <span className="ltr-num">{fmtDate(s.createdAt)}</span>
            </p>
          </div>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          <div className="mb-4 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            {[
              ...exam.parts.map((p) => ({ l: `السؤال ${p.ordinal}`, v: s.partEarned[p.part] ?? 0, m: p.marks, total: false })),
              { l: "المجموع", v: s.total, m: exam.totalMarks, total: true },
            ].map((x, i) => (
              <div key={i} className={`rounded-xl p-2.5 ${x.total ? "bg-teal-700 text-white" : "bg-slate-50"}`}>
                <div className={`text-[11px] font-semibold ${x.total ? "text-teal-100" : "text-slate-500"}`}>{x.l}</div>
                <div className="mt-0.5 text-lg font-extrabold">
                  <Frac a={x.v} b={x.m} />
                </div>
              </div>
            ))}
          </div>
          <div className="mb-4 flex items-center gap-2 text-sm">
            <span className="text-slate-500">التقدير:</span>
            <GradeBadge percent={s.percent} />
            <span className="font-bold text-slate-700">{Math.round(s.percent)}٪</span>
          </div>

          <div className="space-y-2">
            {exam.questions.map((q) => {
              const given = s.answers[String(q.id)];
              const earned = s.earned[q.id] ?? 0;
              const full = earned === q.points;
              const partial = earned > 0 && !full;
              const tone = full
                ? { box: "border-emerald-200 bg-emerald-50/60", dot: "bg-emerald-600", mark: "✓", text: "text-emerald-800" }
                : partial
                  ? { box: "border-amber-200 bg-amber-50/60", dot: "bg-amber-500", mark: "~", text: "text-amber-800" }
                  : { box: "border-rose-200 bg-rose-50/60", dot: "bg-rose-600", mark: "✗", text: "text-rose-800" };
              return (
                <div key={q.id} className={`rounded-xl border px-3 py-2.5 ${tone.box}`}>
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white ${tone.dot}`}>
                      {tone.mark}
                    </span>
                    <div className="min-w-0 text-sm leading-7">
                      <p className="font-bold text-slate-900">
                        <span className="ltr-num text-slate-400">{q.label}</span>{" "}
                        {q.kind === "blanks" ? "أكمل الفراغات" : q.text}
                        {q.points > 1 && (
                          <span className="ms-2 text-xs font-semibold text-slate-500">
                            ({earned}/{q.points})
                          </span>
                        )}
                      </p>
                      <p className="text-slate-700">
                        إجابة الطالب: <b className={tone.text}>{answerLabel(q, given)}</b>
                      </p>
                      {!full && (
                        <p className="text-emerald-800">
                          الإجابة الصحيحة: <b>{correctLabel(q)}</b>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 p-4">
          <button onClick={onPrint} className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-extrabold text-white hover:bg-teal-800">
            طباعة / حفظ PDF
          </button>
          <button onClick={onEdit} className="rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 font-bold text-amber-900 hover:bg-amber-100">
            تعديل الاسم والشعبة
          </button>
          <button onClick={onClose} className="rounded-xl border-2 border-slate-200 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
