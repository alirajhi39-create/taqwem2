"use client";

import { useMemo, useRef, useState } from "react";
import { KIND_LABELS, MAX_OPTIONS, OPTION_LETTERS, TF_LABELS, type ExamFull, type QuestionKind } from "@/lib/exam";
import type { ImportedQuestion } from "@/lib/import-parse";

type Item = ImportedQuestion & { uid: number; include: boolean };
type Mode = "file" | "existing" | "new";

const BLANK_WORDS = /\[\[([^\[\]]+?)\]\]/g;

function issueOf(it: Item): string | null {
  if (it.text.trim().length < 3) return "نص السؤال فارغ";
  if (it.kind === "mcq") {
    const opts = it.options.map((o) => o.trim());
    if (opts.filter(Boolean).length < 2) return "أضف خيارين على الأقل";
    if (opts.some((o) => !o)) return "يوجد خيار فارغ";
    if (new Set(opts).size !== opts.length) return "يوجد خياران متطابقان";
    if (it.correct === null || it.correct >= opts.length) return "حدد الإجابة الصحيحة";
  }
  if (it.kind === "tf" && it.correct === null) return "حدد هل العبارة صحيحة أم خاطئة";
  if (it.kind === "blanks" && [...it.text.matchAll(BLANK_WORDS)].length === 0) return "ضع الكلمة الصحيحة لكل فراغ بين [[ ]]";
  return null;
}

export default function ImportModal({
  exam,
  onClose,
  onImported,
}: {
  exam: ExamFull;
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const [step, setStep] = useState<"pick" | "review">("pick");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<Mode>("new");
  const [existingPart, setExistingPart] = useState<number>(exam.parts[exam.parts.length - 1]?.part ?? 0);
  const [newTitle, setNewTitle] = useState("أسئلة مستوردة");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const hasFileParts = items.some((i) => i.partTitle);
  const included = items.filter((i) => i.include);
  const invalid = included.filter((i) => issueOf(i) !== null);

  const fileGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of included) {
      const t = i.partTitle ?? "أسئلة مستوردة";
      map.set(t, (map.get(t) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [included]);

  async function upload(file: File) {
    setError("");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/teacher/import", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
        questions?: ImportedQuestion[];
        warnings?: string[];
      };
      if (!res.ok) {
        setError(`${data.error ?? "تعذّر رفع الملف"}${data.detail ? ` (${data.detail})` : ""}`);
        return;
      }
      const qs = data.questions ?? [];
      if (qs.length === 0) {
        setError((data.warnings ?? [])[0] ?? "لم يتم التعرف على أي سؤال في الملف");
        return;
      }
      setFileName(file.name);
      setWarnings(data.warnings ?? []);
      setItems(qs.map((q, i) => ({ ...q, uid: i, include: true })));
      setMode(qs.some((q) => q.partTitle) ? "file" : "new");
      setStep("review");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }

  function patch(uid: number, p: Partial<Item>) {
    setItems((arr) => arr.map((i) => (i.uid === uid ? { ...i, ...p } : i)));
  }

  async function save() {
    setError("");
    const toInput = (i: Item) => ({
      kind: i.kind,
      text: i.text,
      options: i.kind === "mcq" ? i.options.map((o) => o.trim()) : undefined,
      correct: i.kind === "blanks" ? undefined : (i.correct ?? undefined),
      distractors: i.kind === "blanks" ? i.distractors : undefined,
      topic: i.topic,
      points: i.points,
    });
    let groups: { part: number | "new"; title?: string; questions: ReturnType<typeof toInput>[] }[];
    if (mode === "file") {
      const order: string[] = [];
      const by = new Map<string, Item[]>();
      for (const i of included) {
        const t = i.partTitle ?? "أسئلة مستوردة";
        if (!by.has(t)) {
          by.set(t, []);
          order.push(t);
        }
        by.get(t)!.push(i);
      }
      groups = order.map((t) => ({ part: "new" as const, title: t, questions: by.get(t)!.map(toInput) }));
    } else if (mode === "existing") {
      groups = [{ part: existingPart, questions: included.map(toInput) }];
    } else {
      groups = [{ part: "new", title: newTitle, questions: included.map(toInput) }];
    }

    setSaving(true);
    try {
      const res = await fetch("/api/teacher/questions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: exam.id, groups }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; count?: number };
      if (!res.ok) {
        setError(data.error ?? "تعذّر حفظ الأسئلة");
        return;
      }
      onImported(data.count ?? included.length);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "w-full rounded-lg border-2 border-slate-200 bg-slate-50 px-3 py-2 text-[14px] outline-none transition focus:border-teal-600 focus:bg-white";

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="fade-up flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 bg-teal-800 px-5 py-4 text-white">
          <h2 className="text-lg font-extrabold">استيراد الأسئلة من ملف</h2>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>

        {step === "pick" && (
          <div className="space-y-4 overflow-y-auto p-5">
            <label
              htmlFor="import-file"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void upload(f);
              }}
              className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-teal-400 bg-teal-50/60 px-4 py-9 text-center transition hover:bg-teal-50"
            >
              <span className="text-4xl">📄</span>
              <span className="text-base font-extrabold text-teal-900">{loading ? "جارٍ قراءة الملف..." : "اضغط لاختيار ملف أو اسحبه هنا"}</span>
              <span className="text-xs text-slate-500">Excel (xlsx) • Word (docx) • PDF • CSV — حتى 4 ميجابايت</span>
              <input
                id="import-file"
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv,.docx,.pdf,.txt"
                className="sr-only"
                disabled={loading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold leading-7 text-rose-700">
                {error}
              </p>
            )}

            <a
              href="/api/teacher/import/template"
              className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200 hover:bg-slate-100"
            >
              <span>
                <b className="block text-sm text-slate-900">تحميل نموذج Excel جاهز</b>
                <span className="text-xs text-slate-500">أدق طريقة للاستيراد: املأ الأعمدة ثم ارفع الملف</span>
              </span>
              <span className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white">تنزيل</span>
            </a>

            <div className="space-y-2 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-7 text-amber-950">
              <p className="font-extrabold">كيف أجهّز ملف Word أو PDF؟</p>
              <ul className="list-disc space-y-0.5 ps-5 text-[13px]">
                <li>
                  رقّم الأسئلة (<b>1- ...</b> أو <b>١) ...</b>) وضع الخيارات بعدها بالحروف <b>(أ) (ب) (ج) (د)</b>.
                </li>
                <li>
                  حدّد الإجابة الصحيحة بكتابة <b>«الإجابة: ب»</b> بعد السؤال، أو بجعل الخيار الصحيح <b>عريضاً (Bold)</b> في ملف Word.
                </li>
                <li>
                  أسئلة صح/خطأ: ضع <b>( )</b> في نهاية العبارة، أو ضعها تحت عنوان فيه كلمتا «صح» و«خطأ».
                </li>
                <li>
                  أسئلة الفراغات: اكتب الكلمة الصحيحة بين <b>[[ ]]</b> مثل <b>[[الطهارة]]</b>.
                </li>
                <li>عناوين مثل «السؤال الأول: ...» تُحوَّل تلقائياً إلى أقسام.</li>
              </ul>
              <p className="text-xs text-amber-800">سيظهر لك كل ما تم استخراجه لتراجعه وتعدّله قبل الحفظ.</p>
            </div>
          </div>
        )}

        {step === "review" && (
          <>
            <div className="space-y-3 overflow-y-auto p-5">
              <div className="rounded-xl bg-teal-50 px-4 py-3 text-sm leading-7 text-teal-950">
                تم التعرف على <b>{items.length}</b> سؤالاً من الملف <b className="break-all">{fileName}</b>. راجع الأسئلة وعدّلها، وأزل علامة ✓ عن أي سؤال لا تريد استيراده.
              </div>
              {warnings.map((w, i) => (
                <p key={i} className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold leading-6 text-amber-900">
                  {w}
                </p>
              ))}

              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <p className="mb-2 text-sm font-extrabold text-slate-800">أين تُضاف الأسئلة؟</p>
                <div className="space-y-2 text-sm">
                  {hasFileParts && (
                    <label className="flex items-start gap-2">
                      <input type="radio" checked={mode === "file"} onChange={() => setMode("file")} className="mt-1.5" />
                      <span>
                        حسب أقسام الملف (تُنشأ أقسام جديدة):{" "}
                        <span className="text-xs text-slate-500">{fileGroups.map(([t, n]) => `${t} (${n})`).join(" • ")}</span>
                      </span>
                    </label>
                  )}
                  {exam.parts.length > 0 && (
                    <label className="flex flex-wrap items-center gap-2">
                      <input type="radio" checked={mode === "existing"} onChange={() => setMode("existing")} />
                      <span>إلى قسم موجود:</span>
                      <select value={existingPart} onChange={(e) => { setExistingPart(Number(e.target.value)); setMode("existing"); }} className={field + " !w-auto min-w-0 max-w-full"}>
                        {exam.parts.map((p) => (
                          <option key={p.part} value={p.part}>
                            السؤال {p.ordinal}: {p.title.slice(0, 40) || "—"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="flex flex-wrap items-center gap-2">
                    <input type="radio" checked={mode === "new"} onChange={() => setMode("new")} />
                    <span>في قسم جديد بعنوان:</span>
                    <input value={newTitle} onChange={(e) => { setNewTitle(e.target.value); setMode("new"); }} className={field + " !w-auto min-w-[12rem] flex-1"} />
                  </label>
                </div>
              </div>

              {items.map((it, idx) => {
                const issue = it.include ? issueOf(it) : null;
                return (
                  <article key={it.uid} className={`rounded-2xl p-3.5 ring-1 ${it.include ? (issue ? "bg-rose-50/40 ring-rose-200" : "bg-white ring-slate-200") : "bg-slate-50 opacity-60 ring-slate-200"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                        <input type="checkbox" checked={it.include} onChange={(e) => patch(it.uid, { include: e.target.checked })} className="h-4 w-4" />
                        سؤال {idx + 1}
                      </label>
                      <div className="flex gap-1">
                        {(["mcq", "tf", "blanks"] as QuestionKind[]).map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() =>
                              patch(it.uid, {
                                kind: k,
                                correct: k === it.kind ? it.correct : null,
                                options: k === "mcq" && it.options.length < 2 ? ["", "", "", ""] : it.options,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${it.kind === k ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                          >
                            {KIND_LABELS[k]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {it.partTitle && <p className="mt-1 text-[11px] text-slate-400">القسم في الملف: {it.partTitle}</p>}

                    <textarea
                      value={it.text}
                      onChange={(e) => patch(it.uid, { text: e.target.value })}
                      rows={2}
                      className={field + " mt-2"}
                      placeholder={it.kind === "blanks" ? "الجملة مع الكلمات الصحيحة بين [[ ]]" : "نص السؤال"}
                    />

                    {it.kind === "mcq" && (
                      <div className="mt-2 space-y-1.5">
                        {it.options.map((o, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => patch(it.uid, { correct: i })}
                              aria-label={`الخيار ${OPTION_LETTERS[i]} هو الصحيح`}
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-extrabold ${it.correct === i ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-slate-500 hover:border-emerald-500"}`}
                            >
                              {it.correct === i ? "✓" : OPTION_LETTERS[i]}
                            </button>
                            <input value={o} onChange={(e) => patch(it.uid, { options: it.options.map((x, j) => (j === i ? e.target.value : x)) })} className={field} />
                            <button
                              type="button"
                              onClick={() =>
                                patch(it.uid, {
                                  options: it.options.filter((_, j) => j !== i),
                                  correct: it.correct === null ? null : it.correct === i ? null : it.correct > i ? it.correct - 1 : it.correct,
                                })
                              }
                              className="shrink-0 rounded-md bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              حذف
                            </button>
                          </div>
                        ))}
                        {it.options.length < MAX_OPTIONS && (
                          <button type="button" onClick={() => patch(it.uid, { options: [...it.options, ""] })} className="rounded-md bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200">
                            + خيار
                          </button>
                        )}
                      </div>
                    )}

                    {it.kind === "tf" && (
                      <div className="mt-2 grid max-w-xs grid-cols-2 gap-2">
                        {[1, 0].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => patch(it.uid, { correct: v })}
                            className={`rounded-lg border-2 py-1.5 text-sm font-extrabold ${it.correct === v ? (v === 1 ? "border-emerald-600 bg-emerald-600 text-white" : "border-rose-600 bg-rose-600 text-white") : "border-slate-200 text-slate-600 hover:border-slate-400"}`}
                          >
                            {TF_LABELS[v]}
                          </button>
                        ))}
                      </div>
                    )}

                    {it.kind === "blanks" && (
                      <input
                        value={it.distractors.join("، ")}
                        onChange={(e) => patch(it.uid, { distractors: e.target.value.split(/[،,;؛]/).map((x) => x.trim()).filter(Boolean) })}
                        placeholder="كلمات مشتتة إضافية (اختياري) — افصل بينها بفاصلة"
                        className={field + " mt-2"}
                      />
                    )}

                    {issue && <p className="mt-2 text-xs font-extrabold text-rose-700">⚠ {issue}</p>}
                  </article>
                );
              })}
            </div>

            <div className="space-y-2 border-t border-slate-100 p-4">
              {error && (
                <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-bold leading-7 text-rose-700">
                  {error}
                </p>
              )}
              {invalid.length > 0 && (
                <p className="text-xs font-bold text-amber-700">أكمل بيانات {invalid.length} سؤال (باللون الأحمر) أو ألغِ تحديدها لتتمكن من الاستيراد.</p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={save}
                  disabled={saving || included.length === 0 || invalid.length > 0 || (mode === "new" && newTitle.trim().length < 2)}
                  className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-extrabold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? "جارٍ الحفظ..." : `استيراد ${included.length} سؤال`}
                </button>
                <button onClick={() => { setStep("pick"); setError(""); }} className="rounded-xl border-2 border-slate-200 px-4 py-3 font-bold text-slate-700 hover:bg-slate-50">
                  ملف آخر
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
