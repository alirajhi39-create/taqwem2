"use client";

import { type Analysis } from "@/lib/analysis";
import { KIND_LABELS, OPTION_LETTERS, TF_LABELS, correctLabel, fillBlanks, type ExamFull } from "@/lib/exam";
import { Card, EmptyState, HBar, LevelBadge, fmt, pctColor } from "./ui";

export default function QuestionsTab({ a, exam }: { a: Analysis; exam: ExamFull }) {
  if (a.n === 0) {
    return <EmptyState title="لا توجد بيانات للتحليل" text="سيظهر تحليل كل سؤال (الصعوبة، التمييز، المشتتات) بعد وصول أول نتيجة." />;
  }

  const sorted = [...a.questions].sort((x, y) => x.pCorrect - y.pCorrect);

  return (
    <div className="space-y-4">
      <Card title="ترتيب الأسئلة من الأصعب إلى الأسهل">
        <div className="space-y-2">
          {sorted.map((s) => (
            <div key={s.q.id} className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 text-center font-extrabold text-slate-700">
                <span className="ltr-num">{s.q.label}</span>
              </span>
              <div className="flex-1">
                <HBar percent={s.pCorrect} height={12} />
              </div>
              <span className="w-12 shrink-0 text-end font-extrabold" style={{ color: pctColor(s.pCorrect) }}>
                {fmt(s.pCorrect, 0)}٪
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">
          سهل: 80٪ فأكثر • متوسط: من 50٪ إلى أقل من 80٪ • صعب: أقل من 50٪ (نسبة متوسط الدرجة المحققة). معامل التمييز = متوسط درجة المجموعة العليا − المجموعة الدنيا (27٪ من الطلاب)، ويحتاج 6 طلاب على الأقل.
        </p>
      </Card>

      {exam.parts.map((part) => (
        <div key={part.part} className="space-y-3">
          <h3 className="rounded-xl bg-teal-800 px-4 py-2 text-sm font-extrabold text-white">
            السؤال {part.ordinal} ({part.marks} درجات)
          </h3>
          <div className="grid gap-3 lg:grid-cols-2">
            {a.questions
              .filter((s) => s.q.part === part.part)
              .map((s) => {
                const q = s.q;
                const labels =
                  q.kind === "tf" ? [TF_LABELS[0], TF_LABELS[1]] : q.options.map((o, i) => `${OPTION_LETTERS[i]}) ${o}`);
                return (
                  <article key={q.id} className="avoid-break rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-700 text-sm font-extrabold text-white">
                          {q.no}
                        </span>
                        <p className="text-sm font-bold leading-7 text-slate-900">
                          {q.kind === "blanks" ? fillBlanks(q.text, q.answer as string[]) : q.text}
                        </p>
                      </div>
                      <LevelBadge level={s.level} label={s.levelLabel} />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-600">{KIND_LABELS[q.kind]}</span>
                      {q.topic && <span>المحور: <b className="text-slate-700">{q.topic}</b></span>}
                      <span>
                        الدرجة الكاملة: <b className="text-slate-800">{s.correct}</b> / {s.n}
                        {s.partial > 0 && <> • جزئية: <b className="text-slate-800">{s.partial}</b></>}
                      </span>
                      <span>
                        التمييز:{" "}
                        <b className="text-slate-800">
                          {s.discrimination === null ? "—" : fmt(s.discrimination, 2)} ({s.discLabel})
                        </b>
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1">
                        <HBar percent={s.pCorrect} height={12} />
                      </div>
                      <span className="text-sm font-extrabold" style={{ color: pctColor(s.pCorrect) }}>
                        {fmt(s.pCorrect, 0)}٪
                      </span>
                    </div>

                    {q.kind === "blanks" ? (
                      <div className="mt-3 space-y-1.5">
                        {(q.answer as string[]).map((w, i) => {
                          const pct = s.n ? ((s.blankCorrect[i] ?? 0) / s.n) * 100 : 0;
                          return (
                            <div key={i} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-700">
                                  الفراغ {i + 1}: <b className="text-emerald-800">«{w}»</b>
                                </span>
                                <span className="shrink-0 font-bold text-slate-600">
                                  {s.blankCorrect[i] ?? 0} أصابوا ({fmt(pct, 0)}٪)
                                </span>
                              </div>
                              <div className="mt-1">
                                <HBar percent={pct} height={5} />
                              </div>
                            </div>
                          );
                        })}
                        {q.options.length > q.blanks && (
                          <p className="text-xs text-slate-500">
                            كلمات مشتتة: {q.options.filter((o) => !(q.answer as string[]).includes(o)).join("، ")}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 space-y-1.5">
                        {labels.map((label, i) => {
                          const count = s.optionCounts[i] ?? 0;
                          const pct = s.n ? (count / s.n) * 100 : 0;
                          const isCorrect = i === q.answer;
                          return (
                            <div key={i} className={`rounded-lg px-2.5 py-1.5 text-xs ${isCorrect ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-slate-50"}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-semibold ${isCorrect ? "text-emerald-800" : "text-slate-700"}`}>
                                  {isCorrect && "✓ "}
                                  {label}
                                </span>
                                <span className="shrink-0 font-bold text-slate-600">
                                  {count} ({fmt(pct, 0)}٪)
                                </span>
                              </div>
                              <div className="mt-1">
                                <HBar percent={pct} color={isCorrect ? "#10b981" : "#94a3b8"} height={5} />
                              </div>
                            </div>
                          );
                        })}
                        {s.blank > 0 && <p className="text-xs text-amber-700">لم يجب: {s.blank}</p>}
                      </div>
                    )}

                    {q.kind === "mcq" && s.topWrong && s.topWrong.percent >= 25 && (
                      <p className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-6 text-rose-800">
                        تنبيه: أكثر خطأ شيوعاً: <b>{labels[s.topWrong.index]}</b> اختاره {fmt(s.topWrong.percent, 0)}٪ من الطلاب.
                      </p>
                    )}
                    {q.kind === "blanks" && <p className="sr-only">{correctLabel(q)}</p>}
                  </article>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}
