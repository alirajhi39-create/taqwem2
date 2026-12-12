"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SchoolHeader } from "@/components/SchoolHeader";
import BlanksQuestion from "@/components/BlanksQuestion";
import {
  OPTION_LETTERS,
  mixSeed,
  seededOrder,
  TF_LABELS,
  isAnswered,
  marksText,
  type AnswerValue,
  type ExamPublic,
  type Question,
  type StudentResult,
} from "@/lib/exam";

type Stage = "intro" | "exam" | "done";

type Draft = {
  stage: Stage;
  name: string;
  section: string;
  answers: Record<string, AnswerValue>;
  startedAt: number | null;
  /** بذرة الخلط العشوائي لترتيب الخيارات لهذا الطالب */
  seed?: number;
  result?: StudentResult;
  doneName?: string;
  doneSection?: string;
};

const EMPTY: Draft = { stage: "intro", name: "", section: "", answers: {}, startedAt: null };

function remainingText(n: number): string {
  if (n === 1) return "سؤال واحد";
  if (n === 2) return "سؤالان";
  if (n <= 10) return `${n} أسئلة`;
  return `${n} سؤالاً`;
}

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function ScoreCard({ r }: { r: StudentResult }) {
  const p = Math.max(0, Math.min(100, r.percent));
  const color = p >= 80 ? "#059669" : p >= 50 ? "#d97706" : "#dc2626";
  const C = 2 * Math.PI * 52;
  const msg =
    p >= 90
      ? "ممتاز! أداء رائع، بارك الله فيك"
      : p >= 80
        ? "جيد جداً، استمر على هذا المستوى"
        : p >= 70
          ? "جيد، وبإمكانك الوصول لما هو أفضل"
          : p >= 50
            ? "مقبول، راجع الدرس مرة أخرى لتتحسن"
            : "لا تيأس، راجع الدرس مع معلمك وستتحسن بإذن الله";
  return (
    <div className="mt-5 rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200">
      <p className="text-sm font-bold text-slate-500">درجتك في الاختبار</p>
      <div className="relative mx-auto mt-3 h-40 w-40">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#e2e8f0" strokeWidth="10" />
          <circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - p / 100)}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div>
            <div className="ltr-num text-4xl font-extrabold leading-none" style={{ color }}>
              {r.score}/{r.total}
            </div>
            <div className="mt-1 text-sm font-bold text-slate-500">{p}٪</div>
          </div>
        </div>
      </div>
      <p className="mt-3 font-extrabold leading-7" style={{ color }}>
        {msg}
      </p>
      {r.parts.length > 1 && (
        <ul className="mt-3 grid gap-1.5 text-sm text-slate-600">
          {r.parts.map((x, i) => (
            <li key={i} className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200">
              <span>السؤال {x.ordinal}</span>
              <b className="ltr-num text-slate-800">
                {x.earned}/{x.max}
              </b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ExamClient({ exam }: { exam: ExamPublic }) {
  const { questions, parts, info } = exam;
  // كل اختبار له مسودته الخاصة على جهاز الطالب
  const STORAGE_KEY = `exam-draft-v2-${exam.id}`;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const seed = draft.seed || 1;
  const shuffleOn = exam.settings.shuffleAnswers;
  /** ترتيب عرض الخيارات لهذا الطالب (الإجابة تُخزَّن دائماً برقم الخيار الأصلي) */
  const optionOrder = useCallback(
    (q: Question): number[] =>
      shuffleOn ? seededOrder(q.options.length, mixSeed(seed, q.id)) : q.options.map((_, i) => i),
    [shuffleOn, seed],
  );
  const banks = useMemo(() => {
    const m: Record<number, Question> = {};
    for (const q of questions) {
      if (q.kind === "blanks") m[q.id] = { ...q, options: optionOrder(q).map((i) => q.options[i]) };
    }
    return m;
  }, [questions, optionOrder]);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [formError, setFormError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [sending, setSending] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // استرجاع المسودة (حتى لا يضيع عمل الطالب إذا أُعيد تحميل الصفحة)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Draft;
        if (parsed && typeof parsed === "object" && parsed.answers) {
          setDraft({ ...EMPTY, ...parsed });
        }
      }
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft, loaded]);

  // مؤقت
  useEffect(() => {
    if (draft.stage !== "exam") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [draft.stage]);

  // تنبيه قبل مغادرة الصفحة أثناء الاختبار
  useEffect(() => {
    if (draft.stage !== "exam") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [draft.stage]);

  const answeredCount = useMemo(
    () => questions.filter((q) => isAnswered(q, draft.answers[String(q.id)])).length,
    [questions, draft.answers],
  );
  const unanswered = useMemo(
    () => questions.filter((q) => !isAnswered(q, draft.answers[String(q.id)])),
    [questions, draft.answers],
  );
  const allAnswered = unanswered.length === 0;
  const elapsed = draft.startedAt ? Math.max(0, Math.floor((now - draft.startedAt) / 1000)) : 0;
  const progress = (answeredCount / questions.length) * 100;

  const scrollToQuestion = useCallback((id: number) => {
    const el = document.getElementById(`q-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  function startExam() {
    const name = draft.name.replace(/\s+/g, " ").trim();
    if (name.length < 3) {
      setFormError("يرجى كتابة اسم الطالب كاملاً");
      return;
    }
    if (!draft.section) {
      setFormError("يرجى اختيار الشعبة (أ أو ب)");
      return;
    }
    setFormError("");
    setNow(Date.now());
    setDraft((d) => ({
      ...d,
      name,
      stage: "exam",
      startedAt: Date.now(),
      answers: {},
      seed: Math.floor(Math.random() * 2147483646) + 1,
    }));
    window.scrollTo({ top: 0 });
  }

  function choose(id: number, value: AnswerValue) {
    setDraft((d) => ({ ...d, answers: { ...d.answers, [String(id)]: value } }));
  }

  async function doSubmit() {
    if (unanswered.length > 0 || sending) return;
    setSending(true);
    setSubmitError("");
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examId: exam.id,
          name: draft.name,
          section: draft.section,
          answers: draft.answers,
          durationSeconds: elapsed,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; result?: StudentResult };
      if (!res.ok) {
        setSubmitError(data.error ?? "تعذّر إرسال الإجابات، تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
        return;
      }
      setDraft({ ...EMPTY, stage: "done", doneName: draft.name, doneSection: draft.section, result: data.result });
      window.scrollTo({ top: 0 });
    } catch {
      setSubmitError("تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى؛ إجاباتك محفوظة ولن تضيع.");
    } finally {
      setSending(false);
    }
  }

  function newStudent() {
    setDraft(EMPTY);
    setFormError("");
    setSubmitError("");
    window.scrollTo({ top: 0 });
  }

  if (!loaded) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" />
      </main>
    );
  }

  // ───────────────────────── شاشة الشكر ─────────────────────────
  if (draft.stage === "done") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">
        <div className="fade-up rounded-3xl bg-white p-8 text-center shadow-xl shadow-teal-900/10 ring-1 ring-teal-900/10">
          <div className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-full bg-emerald-100">
            <svg viewBox="0 0 24 24" className="h-11 w-11 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">تم إرسال إجاباتك إلى المعلم بنجاح</h1>
          <p className="mt-3 text-slate-600">
            الطالب: <b className="text-slate-900">{draft.doneName}</b>
            <span className="mx-2 text-slate-300">|</span>
            الشعبة: <b className="text-slate-900">{draft.doneSection}</b>
          </p>
          {draft.result && <ScoreCard r={draft.result} />}
          <p className="mt-5 rounded-2xl bg-teal-50 px-4 py-3 text-sm leading-7 text-teal-900">
            بارك الله فيك وجزاك خيراً على اجتهادك
            <br />
            ستظهر النتيجة للمعلم <b>{info.teacher}</b> في لوحة المعلم.
          </p>
          <button
            onClick={newStudent}
            className="mt-7 w-full rounded-2xl border-2 border-teal-700 px-5 py-3 font-bold text-teal-800 transition hover:bg-teal-50 active:scale-[0.99]"
          >
            دخول طالب آخر على هذا الجهاز
          </button>
        </div>
      </main>
    );
  }

  // ───────────────────────── شاشة البداية ─────────────────────────
  if (draft.stage === "intro") {
    return (
      <main className="mx-auto max-w-2xl px-4 py-5 sm:py-8">
        <SchoolHeader info={info} />

        <section className="fade-up mt-4 overflow-hidden rounded-3xl bg-white shadow-xl shadow-teal-900/10 ring-1 ring-teal-900/10">
          <div className="bg-gradient-to-l from-teal-800 to-teal-600 px-6 py-6 text-center text-white">
            <h1 className="text-2xl font-extrabold sm:text-3xl">{info.examTitle}</h1>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm">
              <span className="rounded-full bg-white/15 px-3 py-1">{questions.length} سؤالاً</span>
              <span className="rounded-full bg-white/15 px-3 py-1">الدرجة الكلية: {exam.totalMarks}</span>
              <span className="rounded-full bg-white/15 px-3 py-1">{parts.length} أسئلة رئيسية</span>
            </div>
          </div>

          <div className="space-y-5 p-5 sm:p-7">
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-bold text-slate-700">
                اسم الطالب <span className="text-rose-600">*</span>
              </label>
              <input
                id="name"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="اكتب اسمك الثلاثي"
                autoComplete="off"
                maxLength={80}
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-lg outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-bold text-slate-700">
                الشعبة <span className="text-rose-600">*</span>
              </span>
              <div
                className={`grid gap-3 ${
                  info.sections.length <= 2 ? "grid-cols-2" : info.sections.length === 3 ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4"
                }`}
              >
                {info.sections.map((s) => {
                  const active = draft.section === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, section: s }))}
                      aria-pressed={active}
                      className={`break-words rounded-2xl border-2 px-1 py-4 text-xl font-extrabold transition active:scale-[0.98] ${
                        active
                          ? "border-teal-700 bg-teal-700 text-white shadow-lg shadow-teal-700/25"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400"
                      }`}
                    >
                      <span className="text-sm font-semibold opacity-80">شعبة </span>
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            <ul className="space-y-1.5 rounded-2xl bg-amber-50 px-5 py-4 text-sm leading-7 text-amber-900">
              <li>• اقرأ كل سؤال جيداً ثم اختر الإجابة الصحيحة.</li>
              <li>• يجب حل جميع الأسئلة، ثم يظهر زر الإرسال في نهاية الاختبار.</li>
              <li>• يمكنك تغيير إجابتك قبل الضغط على زر الإرسال.</li>
              <li>• بعد الإرسال لا يمكن تعديل الإجابات.</li>
            </ul>

            {formError && (
              <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                {formError}
              </p>
            )}

            <button
              onClick={startExam}
              className="w-full rounded-2xl bg-teal-700 px-6 py-4 text-lg font-extrabold text-white shadow-lg shadow-teal-700/30 transition hover:bg-teal-800 active:scale-[0.99]"
            >
              ابدأ الاختبار
            </button>
          </div>
        </section>

        <footer className="mt-6 text-center text-xs text-slate-500">
          <p>
            معلم المادة: <b>{info.teacher}</b> — مع تمنياتنا لكم بالتوفيق والنجاح
          </p>
          <Link href="/teacher" className="mt-2 inline-block rounded-full px-3 py-1 font-semibold text-teal-800 underline-offset-4 hover:underline">
            دخول المعلم
          </Link>
        </footer>
      </main>
    );
  }

  // ───────────────────────── شاشة الاختبار ─────────────────────────
  return (
    <div ref={topRef} className="min-h-dvh pb-10">
      {/* شريط التقدم الثابت */}
      <div className="sticky top-0 z-30 border-b border-teal-900/10 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold text-slate-900">{draft.name}</div>
            <div className="text-xs text-slate-500">شعبة {draft.section}</div>
          </div>
          <div className="text-center">
            <div className="text-[11px] text-slate-500">الوقت</div>
            <div className="ltr-num text-sm font-bold text-teal-800">{fmtTime(elapsed)}</div>
          </div>
          <div className="text-center">
            <div className="text-[11px] text-slate-500">المُجاب</div>
            <div className="ltr-num text-sm font-bold text-teal-800">
              {answeredCount}/{questions.length}
            </div>
          </div>
        </div>
        <div className="h-1.5 bg-slate-100">
          <div className="h-full bg-gradient-to-l from-teal-500 to-emerald-500 transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <main className="mx-auto max-w-2xl space-y-6 px-4 pt-5">
        <SchoolHeader info={info} compact />
        <h1 className="text-center text-xl font-extrabold text-teal-900 sm:text-2xl">{info.examTitle}</h1>

        {parts.map((part) => (
          <section key={part.part} className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-teal-800 px-4 py-3 text-white shadow-md">
              <h2 className="text-[15px] font-extrabold leading-7 sm:text-base">
                السؤال {part.ordinal}: {part.title}
              </h2>
              <span className="shrink-0 rounded-xl bg-white/20 px-3 py-1 text-xs font-bold">{marksText(part.marks)}</span>
            </div>

            {questions
              .filter((q) => q.part === part.part)
              .map((q) => {
                const selected = draft.answers[String(q.id)];
                const answered = isAnswered(q, selected);
                return (
                  <article
                    id={`q-${q.id}`}
                    key={q.id}
                    className={`scroll-mt-24 rounded-2xl bg-white p-4 shadow-sm ring-1 transition ${
                      answered ? "ring-teal-600/30" : "ring-slate-200"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${
                          answered ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {q.no}
                      </span>
                      <p className="text-[17px] font-bold leading-8 text-slate-900">
                        {q.kind === "blanks" ? "أكمل الجملة التالية بسحب الكلمة المناسبة إلى كل فراغ:" : q.text}
                      </p>
                    </div>

                    {q.kind === "blanks" ? (
                      <BlanksQuestion q={banks[q.id] ?? q} value={Array.isArray(selected) ? selected : null} onChange={(v) => choose(q.id, v)} />
                    ) : q.kind === "mcq" ? (
                      <div className="mt-3 grid gap-2">
                        {optionOrder(q).map((orig, k) => {
                          const opt = q.options[orig];
                          const active = selected === orig;
                          return (
                            <button
                              key={orig}
                              type="button"
                              onClick={() => choose(q.id, orig)}
                              aria-pressed={active}
                              className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-3 text-start text-[16px] font-semibold leading-7 transition active:scale-[0.99] ${
                                active
                                  ? "border-teal-700 bg-teal-50 text-teal-950"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-slate-50"
                              }`}
                            >
                              <span
                                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${
                                  active ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {OPTION_LETTERS[k]}
                              </span>
                              <span className="flex-1">{opt}</span>
                              {active && <span className="text-teal-700">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        {[1, 0].map((v) => {
                          const active = selected === v;
                          const isTrue = v === 1;
                          return (
                            <button
                              key={v}
                              type="button"
                              onClick={() => choose(q.id, v)}
                              aria-pressed={active}
                              className={`rounded-xl border-2 py-3 text-lg font-extrabold transition active:scale-[0.98] ${
                                active
                                  ? isTrue
                                    ? "border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                                    : "border-rose-600 bg-rose-600 text-white shadow-md shadow-rose-600/25"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                              }`}
                            >
                              {isTrue ? "✓ " : "✗ "}
                              {TF_LABELS[v]}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
          </section>
        ))}

        <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <p className="text-center font-extrabold text-slate-800">انتهت الأسئلة</p>
          <p className="mt-1 text-center text-sm text-slate-600">مع تمنياتنا لكم بالتوفيق والنجاح — معلم المادة: {info.teacher}</p>

          {allAnswered ? (
            <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-bold leading-7 text-emerald-800">
              أحسنت! أجبت عن جميع الأسئلة، يمكنك الآن إرسال الاختبار إلى المعلم.
            </p>
          ) : (
            <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-bold leading-7">
                لا يمكن إرسال الاختبار قبل حل جميع الأسئلة — المتبقي: {remainingText(unanswered.length)}. اضغط على رقم السؤال للانتقال إليه:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {unanswered.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => scrollToQuestion(q.id)}
                    className="rounded-lg bg-amber-200/70 px-3 py-1.5 text-sm font-extrabold text-amber-950 hover:bg-amber-200"
                  >
                    <span className="ltr-num">
                      {q.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {submitError && (
            <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold leading-7 text-rose-700">
              {submitError}
            </p>
          )}

          <button
            onClick={() => void doSubmit()}
            disabled={!allAnswered || sending}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-6 py-4 text-lg font-extrabold text-white shadow-lg shadow-teal-700/30 transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {sending ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                جارٍ الإرسال...
              </>
            ) : allAnswered ? (
              <>إرسال الاختبار إلى المعلم</>
            ) : (
              <>أكمل حل جميع الأسئلة لتفعيل الإرسال</>
            )}
          </button>
        </section>
      </main>
    </div>
  );
}
