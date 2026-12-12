"use client";

import { useMemo, useRef, useState } from "react";
import {
  BLANK_SPLIT,
  KIND_LABELS,
  MAX_OPTIONS,
  MIN_OPTIONS,
  OPTION_LETTERS,
  TF_LABELS,
  type ExamFull,
  type FullQuestion,
  type QuestionKind,
} from "@/lib/exam";
import { BLANK_SOURCE_RE } from "@/lib/question-input";

/** يحوّل نص الفراغات المخزّن (____) إلى صيغة المحرر ([[الكلمة]]). */
function toSource(q: FullQuestion): string {
  const answer = q.answer as string[];
  let i = 0;
  return q.text.replace(new RegExp(BLANK_SPLIT.source, "g"), () => `[[${answer[i++] ?? ""}]]`);
}

/** الكلمات المشتتة = بنك الكلمات بعد خصم الكلمات الصحيحة. */
function toDistractors(q: FullQuestion): string {
  const pool = [...q.options];
  for (const w of q.answer as string[]) {
    const i = pool.indexOf(w);
    if (i >= 0) pool.splice(i, 1);
  }
  return pool.join("\n");
}

export default function QuestionEditor({
  exam,
  editing,
  initialPart,
  submissionsCount,
  onClose,
  onSaved,
}: {
  exam: ExamFull;
  editing: FullQuestion | null;
  initialPart: number | "new";
  submissionsCount: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [part, setPart] = useState<number | "new">(editing ? editing.part : initialPart);
  const [partTitle, setPartTitle] = useState("");
  const [kind, setKind] = useState<QuestionKind>(editing?.kind ?? "mcq");
  const [text, setText] = useState(editing ? (editing.kind === "blanks" ? toSource(editing) : editing.text) : "");
  const [options, setOptions] = useState<string[]>(
    editing?.kind === "mcq" ? [...editing.options] : ["", "", "", ""],
  );
  const [correct, setCorrect] = useState<number>(editing?.kind === "mcq" ? (editing.answer as number) : -1);
  const [tfCorrect, setTfCorrect] = useState<number>(editing?.kind === "tf" ? (editing.answer as number) : -1);
  const [distractors, setDistractors] = useState(editing?.kind === "blanks" ? toDistractors(editing) : "");
  const [topic, setTopic] = useState(editing?.topic ?? "");
  const [points, setPoints] = useState(editing && editing.kind !== "blanks" ? editing.points : 1);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const topics = useMemo(() => [...new Set(exam.questions.map((q) => q.topic).filter(Boolean))], [exam.questions]);
  const blankWords = useMemo(() => [...text.matchAll(BLANK_SOURCE_RE)].map((m) => m[1].trim()), [text]);
  const distractorList = useMemo(() => distractors.split("\n").map((d) => d.trim()).filter(Boolean), [distractors]);

  function wrapSelection() {
    const el = textRef.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    if (a === b) {
      setError("حدّد الكلمة داخل الجملة بالمؤشر أولاً ثم اضغط الزر");
      return;
    }
    setError("");
    const sel = text.slice(a, b).trim();
    if (!sel) return;
    setText(text.slice(0, a) + `[[${sel}]]` + text.slice(b));
  }

  async function save() {
    setError("");
    let payload: Record<string, unknown> = { examId: exam.id, part, partTitle, kind, text, topic, points };

    if (kind === "mcq") {
      if (options.every((o) => !o.trim())) return setError("اكتب خيارات السؤال");
      if (correct < 0 || !options[correct]?.trim()) return setError("حدد الإجابة الصحيحة بالضغط على الدائرة بجانبها");
      const cleaned: string[] = [];
      let newCorrect = -1;
      options.forEach((o, i) => {
        if (o.trim()) {
          if (i === correct) newCorrect = cleaned.length;
          cleaned.push(o.trim());
        }
      });
      payload = { ...payload, options: cleaned, correct: newCorrect };
    } else if (kind === "tf") {
      if (tfCorrect < 0) return setError("حدد هل العبارة صحيحة أم خاطئة");
      payload = { ...payload, correct: tfCorrect };
    } else {
      payload = { ...payload, distractors: distractorList };
    }

    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/teacher/questions/${editing.id}` : "/api/teacher/questions", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر حفظ السؤال");
        return;
      }
      onSaved();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  const field = "w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10";
  const label = "mb-1.5 block text-sm font-bold text-slate-700";

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="fade-up flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 bg-teal-800 px-5 py-4 text-white">
          <h2 className="text-lg font-extrabold">{editing ? "تعديل السؤال" : "إضافة سؤال جديد"}</h2>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {editing && submissionsCount > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-7 text-amber-900">
              يوجد {submissionsCount} نتيجة مسجلة. ستُعاد تصحيح النتائج تلقائياً بعد الحفظ. انتبه: تغيير ترتيب الخيارات أو حذف خيار قد يغيّر
              تصحيح إجابات الطلاب السابقة.
            </p>
          )}

          {/* القسم */}
          <div>
            <label className={label}>القسم (السؤال الرئيسي)</label>
            <select value={String(part)} onChange={(e) => setPart(e.target.value === "new" ? "new" : Number(e.target.value))} className={field}>
              {exam.parts.map((p) => (
                <option key={p.part} value={p.part}>
                  السؤال {p.ordinal}: {p.title || "—"}
                </option>
              ))}
              <option value="new">+ قسم جديد…</option>
            </select>
            {part === "new" && (
              <input
                value={partTitle}
                onChange={(e) => setPartTitle(e.target.value)}
                placeholder="عنوان القسم، مثل: أكمل الفراغات بالكلمات المناسبة:"
                className={field + " mt-2"}
              />
            )}
          </div>

          {/* النوع */}
          <div>
            <span className={label}>نوع السؤال</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(["mcq", "tf", "blanks"] as QuestionKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setKind(k);
                    setError("");
                  }}
                  className={`rounded-xl border-2 px-3 py-3 text-sm font-extrabold transition ${
                    kind === k ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-200 text-slate-600 hover:border-slate-400"
                  }`}
                >
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </div>

          {/* النص */}
          <div>
            <label className={label}>{kind === "blanks" ? "الجملة (ضع الكلمة الصحيحة بين [[ ]])" : kind === "tf" ? "العبارة" : "نص السؤال"}</label>
            <textarea
              ref={textRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={kind === "blanks" ? 4 : 3}
              placeholder={kind === "blanks" ? "مثال: من شروط الصلاة [[الطهارة]] و[[ستر العورة]]" : "اكتب السؤال هنا"}
              className={field}
            />
            {kind === "blanks" && (
              <div className="mt-2 space-y-2 rounded-xl bg-teal-50/70 p-3 text-sm leading-7 text-slate-700">
                <p>
                  اكتب الجملة كاملة ثم ضع <b>الكلمة الصحيحة</b> لكل فراغ بين <b className="ltr-num">[[ ]]</b>. أو حدّد الكلمة بالمؤشر واضغط:
                  <button type="button" onClick={wrapSelection} className="ms-2 rounded-lg bg-teal-700 px-3 py-1 text-xs font-bold text-white hover:bg-teal-800">
                    اجعل النص المحدد فراغاً
                  </button>
                </p>
                <p className="text-xs text-slate-500">
                  سيُحوَّل كل [[كلمة]] إلى فراغ يسحب الطالب إليه الكلمة، وتُعطى درجة لكل فراغ صحيح.
                </p>
              </div>
            )}
          </div>

          {/* خيارات mcq */}
          {kind === "mcq" && (
            <div>
              <span className={label}>الخيارات (اضغط الدائرة لتحديد الإجابة الصحيحة)</span>
              <div className="space-y-2">
                {options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrect(i)}
                      aria-label={`الخيار ${OPTION_LETTERS[i]} هو الإجابة الصحيحة`}
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-sm font-extrabold transition ${
                        correct === i ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-500 hover:border-emerald-500"
                      }`}
                    >
                      {correct === i ? "✓" : OPTION_LETTERS[i]}
                    </button>
                    <input
                      value={o}
                      onChange={(e) => setOptions((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={`الخيار ${OPTION_LETTERS[i]}`}
                      className={field}
                    />
                    {options.length > MIN_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => {
                          setOptions((arr) => arr.filter((_, j) => j !== i));
                          setCorrect((c) => (c === i ? -1 : c > i ? c - 1 : c));
                        }}
                        className="shrink-0 rounded-lg bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                      >
                        حذف
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {options.length < MAX_OPTIONS && (
                <button type="button" onClick={() => setOptions((arr) => [...arr, ""])} className="mt-2 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-200">
                  + إضافة خيار
                </button>
              )}
            </div>
          )}

          {/* صح/خطأ */}
          {kind === "tf" && (
            <div>
              <span className={label}>الإجابة الصحيحة</span>
              <div className="grid grid-cols-2 gap-3">
                {[1, 0].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTfCorrect(v)}
                    className={`rounded-xl border-2 py-3 text-lg font-extrabold transition ${
                      tfCorrect === v
                        ? v === 1
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-200 text-slate-600 hover:border-slate-400"
                    }`}
                  >
                    {TF_LABELS[v]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* فراغات */}
          {kind === "blanks" && (
            <div className="space-y-3">
              <div>
                <label className={label}>كلمات مشتتة إضافية (اختياري — كلمة في كل سطر)</label>
                <textarea
                  value={distractors}
                  onChange={(e) => setDistractors(e.target.value)}
                  rows={3}
                  placeholder={"مثال:\nالصيام\nالزكاة"}
                  className={field}
                />
              </div>
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <p className="mb-2 text-xs font-bold text-slate-500">
                  معاينة بنك الكلمات الذي سيراه الطالب ({blankWords.length} فراغ، تُخلط الكلمات تلقائياً):
                </p>
                <div className="flex flex-wrap gap-2">
                  {blankWords.map((w, i) => (
                    <span key={`c${i}`} className="rounded-lg border-2 border-emerald-500 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-900">
                      {w || "…"} <span className="text-[10px] font-semibold text-emerald-700">صحيحة</span>
                    </span>
                  ))}
                  {distractorList.map((w, i) => (
                    <span key={`d${i}`} className="rounded-lg border-2 border-slate-300 bg-white px-3 py-1 text-sm font-bold text-slate-600">
                      {w} <span className="text-[10px] font-semibold text-slate-400">مشتتة</span>
                    </span>
                  ))}
                  {blankWords.length === 0 && <span className="text-sm text-slate-400">لم تُحدَّد فراغات بعد</span>}
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label}>المحور / الموضوع (اختياري)</label>
              <input value={topic} onChange={(e) => setTopic(e.target.value)} list="topics-list" placeholder="مثال: الصيام" className={field} maxLength={60} />
              <datalist id="topics-list">
                {topics.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
            {kind !== "blanks" && (
              <div>
                <label className={label}>درجة السؤال</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={points}
                  onChange={(e) => setPoints(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  className={field}
                />
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold leading-7 text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2 border-t border-slate-100 p-4">
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-extrabold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {saving ? "جارٍ الحفظ..." : editing ? "حفظ التعديلات" : "إضافة السؤال"}
          </button>
          <button onClick={onClose} className="rounded-xl border-2 border-slate-200 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
