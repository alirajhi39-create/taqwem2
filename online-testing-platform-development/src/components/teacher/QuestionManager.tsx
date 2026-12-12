"use client";

import { Fragment, useState } from "react";
import {
  BLANK_SPLIT,
  KIND_LABELS,
  OPTION_LETTERS,
  TF_LABELS,
  marksText,
  type ExamFull,
  type FullQuestion,
} from "@/lib/exam";
import ImportModal from "./ImportModal";
import QuestionEditor from "./QuestionEditor";
import { Card, EmptyState } from "./ui";

type EditorState = { editing: FullQuestion | null; part: number | "new" } | null;

function BlanksPreview({ q }: { q: FullQuestion }) {
  const segs = q.text.split(BLANK_SPLIT);
  const ans = q.answer as string[];
  return (
    <p className="text-[15px] font-bold leading-8 text-slate-900">
      {segs.map((s, i) => (
        <Fragment key={i}>
          {s}
          {i < segs.length - 1 && (
            <mark className="mx-1 rounded-lg bg-emerald-100 px-2 py-0.5 font-extrabold text-emerald-900">{ans[i]}</mark>
          )}
        </Fragment>
      ))}
    </p>
  );
}

export default function QuestionManager({
  exam,
  submissionsCount,
  onChanged,
  notify,
}: {
  exam: ExamFull;
  submissionsCount: number;
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const [editor, setEditor] = useState<EditorState>(null);
  const [titleEdit, setTitleEdit] = useState<{ part: number; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  async function call(url: string, init: RequestInit, okMsg?: string): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, init);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        notify(data.error ?? "تعذّر تنفيذ العملية");
        return false;
      }
      if (okMsg) notify(okMsg);
      onChanged();
      return true;
    } catch {
      notify("تعذّر الاتصال بالخادم");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function move(q: FullQuestion, dir: "up" | "down") {
    void call(`/api/teacher/questions/${q.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ move: dir }),
    });
  }

  function remove(q: FullQuestion) {
    const extra = submissionsCount > 0 ? `\nسيتم احتساب النتائج الحالية من جديد بدون هذا السؤال (${submissionsCount} نتيجة).` : "";
    if (!window.confirm(`حذف السؤال ${q.label} نهائياً؟${extra}`)) return;
    void call(`/api/teacher/questions/${q.id}`, { method: "DELETE" }, "تم حذف السؤال");
  }

  function toggleSetting(key: "shuffleAnswers" | "showScore", value: boolean) {
    void call(
      "/api/teacher/settings",
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examId: exam.id, [key]: value }) },
      "تم حفظ الإعداد",
    );
  }

  async function saveTitle() {
    if (!titleEdit) return;
    const ok = await call(
      "/api/teacher/parts",
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examId: exam.id, ...titleEdit }) },
      "تم حفظ عنوان القسم",
    );
    if (ok) setTitleEdit(null);
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm leading-7 text-slate-600">
            <b className="text-slate-900">{exam.questions.length}</b> سؤالاً في <b className="text-slate-900">{exam.parts.length}</b> أقسام — الدرجة الكلية{" "}
            <b className="text-slate-900">{exam.totalMarks}</b>. أي تعديل يُطبَّق فوراً على الطلاب الجدد، وتُعاد تصحيح النتائج المسجلة تلقائياً.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setEditor({ editing: null, part: exam.parts.length ? exam.parts[exam.parts.length - 1].part : "new" })}
              className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-extrabold text-white shadow-md shadow-teal-700/25 hover:bg-teal-800"
            >
              + إضافة سؤال
            </button>
            <button
              onClick={() => setEditor({ editing: null, part: "new" })}
              className="rounded-xl border-2 border-teal-700 px-4 py-2.5 text-sm font-extrabold text-teal-800 hover:bg-teal-50"
            >
              + قسم جديد
            </button>
            <button
              onClick={() => setImportOpen(true)}
              className="rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-2.5 text-sm font-extrabold text-amber-900 hover:bg-amber-100"
            >
              استيراد من ملف
            </button>
          </div>
        </div>
      </Card>

      <Card title="إعدادات الاختبار">
        <div className="space-y-3">
          {(
            [
              {
                key: "shuffleAnswers" as const,
                title: "خلط الإجابات لكل طالب",
                desc: "يُعرض ترتيب خيارات الاختيار من متعدد وكلمات بنك الفراغات بشكل مختلف لكل طالب، فلا يستطيع نقل رمز الإجابة (أ، ب، ج) من زميله.",
              },
              {
                key: "showScore" as const,
                title: "إظهار درجة الطالب بعد الإرسال",
                desc: "تظهر للطالب درجته وتقديره مباشرة بعد إرسال الاختبار (بدون كشف الإجابات الصحيحة).",
              },
            ]
          ).map((o) => {
            const on = exam.settings[o.key];
            return (
              <div key={o.key} className="flex items-start justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
                <div>
                  <p className="font-extrabold text-slate-900">{o.title}</p>
                  <p className="mt-0.5 text-xs leading-6 text-slate-500">{o.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={o.title}
                  disabled={busy}
                  onClick={() => toggleSetting(o.key, !on)}
                  className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-teal-600" : "bg-slate-300"}`}
                >
                  <span
                    className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "end-0.5" : "start-0.5"}`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {exam.parts.length === 0 && (
        <EmptyState title="لا توجد أسئلة" text="اضغط «إضافة سؤال» لبدء بناء الاختبار: اختيار من متعدد، صح وخطأ، أو فراغات بالسحب والإفلات." />
      )}

      {exam.parts.map((part) => {
        const list = exam.questions.filter((q) => q.part === part.part);
        return (
          <section key={part.part} className="space-y-2.5">
            <div className="rounded-2xl bg-teal-800 px-4 py-3 text-white shadow-md">
              {titleEdit?.part === part.part ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={titleEdit.title}
                    onChange={(e) => setTitleEdit({ part: part.part, title: e.target.value })}
                    className="min-w-0 flex-1 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none"
                    autoFocus
                  />
                  <button onClick={saveTitle} disabled={busy} className="rounded-lg bg-white px-3 py-2 text-sm font-extrabold text-teal-800">
                    حفظ
                  </button>
                  <button onClick={() => setTitleEdit(null)} className="rounded-lg bg-white/15 px-3 py-2 text-sm font-bold">
                    إلغاء
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[15px] font-extrabold leading-7">
                    السؤال {part.ordinal}: {part.title || "(بدون عنوان)"}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold">{marksText(part.marks)}</span>
                    <button
                      onClick={() => setTitleEdit({ part: part.part, title: part.title })}
                      className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold hover:bg-white/25"
                    >
                      تعديل العنوان
                    </button>
                    <button
                      onClick={() => setEditor({ editing: null, part: part.part })}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-teal-800 hover:bg-teal-50"
                    >
                      + سؤال
                    </button>
                  </div>
                </div>
              )}
            </div>

            {list.map((q, idx) => (
              <article key={q.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-700 text-sm font-extrabold text-white">{q.no}</span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-600">{KIND_LABELS[q.kind]}</span>
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-800">{marksText(q.points)}</span>
                      {q.topic && <span className="rounded-md bg-teal-50 px-2 py-0.5 font-bold text-teal-800">{q.topic}</span>}
                    </div>

                    {q.kind === "blanks" ? (
                      <>
                        <BlanksPreview q={q} />
                        <p className="mt-1.5 text-xs text-slate-500">
                          بنك الكلمات: {q.options.join(" • ")}
                        </p>
                      </>
                    ) : (
                      <p className="text-[15px] font-bold leading-8 text-slate-900">{q.text}</p>
                    )}

                    {q.kind === "mcq" && (
                      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                        {q.options.map((o, i) => (
                          <li
                            key={i}
                            className={`rounded-lg px-2.5 py-1.5 text-sm ${
                              i === q.answer ? "bg-emerald-50 font-bold text-emerald-900 ring-1 ring-emerald-200" : "bg-slate-50 text-slate-600"
                            }`}
                          >
                            {i === q.answer && "✓ "}
                            {OPTION_LETTERS[i]}) {o}
                          </li>
                        ))}
                      </ul>
                    )}
                    {q.kind === "tf" && (
                      <p className="mt-1.5 text-sm">
                        الإجابة الصحيحة:{" "}
                        <b className={q.answer === 1 ? "text-emerald-700" : "text-rose-700"}>{TF_LABELS[q.answer as number]}</b>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-3">
                  <button disabled={busy || idx === 0} onClick={() => move(q, "up")} title="تحريك للأعلى" className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-30">
                    ▲ أعلى
                  </button>
                  <button disabled={busy || idx === list.length - 1} onClick={() => move(q, "down")} title="تحريك للأسفل" className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-30">
                    ▼ أسفل
                  </button>
                  <button onClick={() => setEditor({ editing: q, part: q.part })} className="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-extrabold text-teal-800 hover:bg-teal-100">
                    تعديل
                  </button>
                  <button disabled={busy} onClick={() => remove(q)} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100">
                    حذف
                  </button>
                </div>
              </article>
            ))}
          </section>
        );
      })}

      {importOpen && (
        <ImportModal
          exam={exam}
          onClose={() => setImportOpen(false)}
          onImported={(n) => {
            setImportOpen(false);
            notify(`تم استيراد ${n} سؤالاً ✓`);
            onChanged();
          }}
        />
      )}

      {editor && (
        <QuestionEditor
          key={editor.editing?.id ?? `new-${String(editor.part)}`}
          exam={exam}
          editing={editor.editing}
          initialPart={editor.part}
          submissionsCount={submissionsCount}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            notify("تم حفظ السؤال ✓");
            onChanged();
          }}
        />
      )}
    </div>
  );
}
