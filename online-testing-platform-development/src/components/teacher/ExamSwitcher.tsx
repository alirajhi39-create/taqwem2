"use client";

import { useState } from "react";
import type { ExamFull, ExamSummary } from "@/lib/exam";

export default function ExamSwitcher({
  exams,
  exam,
  onSwitch,
  onCreated,
  onChanged,
  notify,
}: {
  exams: ExamSummary[];
  exam: ExamFull;
  onSwitch: (id: number) => void;
  onCreated: (id: number) => void;
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const link = typeof window !== "undefined" ? `${window.location.origin}/e/${exam.slug}` : `/e/${exam.slug}`;

  async function copy(url: string, msg: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify(msg);
    } catch {
      window.prompt("انسخ الرابط:", url);
    }
  }

  async function toggleActive() {
    setBusy(true);
    try {
      const res = await fetch(`/api/teacher/exams/${exam.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !exam.isActive }),
      });
      if (!res.ok) notify("تعذّر تغيير حالة الاختبار");
      else {
        notify(exam.isActive ? "تم إغلاق الاختبار (لن يستقبل إجابات)" : "تم تفعيل الاختبار");
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-slate-700">الاختبارات:</span>
        {exams.map((e) => {
          const active = e.id === exam.id;
          return (
            <button
              key={e.id}
              onClick={() => onSwitch(e.id)}
              aria-pressed={active}
              className={`rounded-xl px-3.5 py-2 text-sm font-extrabold transition ${
                active ? "bg-teal-700 text-white shadow-md shadow-teal-700/25" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {e.subject} <span className={`text-xs font-semibold ${active ? "text-teal-100" : "text-slate-400"}`}>• {e.grade}</span>
              {!e.isActive && <span className="ms-1.5 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">مغلق</span>}
              <span className={`ms-1.5 text-[11px] font-semibold ${active ? "text-teal-100" : "text-slate-400"}`}>({e.submissions})</span>
            </button>
          );
        })}
        <button
          onClick={() => setCreating(true)}
          className="rounded-xl border-2 border-dashed border-teal-600 px-3.5 py-1.5 text-sm font-extrabold text-teal-800 hover:bg-teal-50"
        >
          + اختبار جديد
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
        <span className="text-xs font-bold text-slate-500">رابط هذا الاختبار للطلاب:</span>
        <a href={`/e/${exam.slug}`} target="_blank" rel="noreferrer" dir="ltr" className="min-w-0 flex-1 truncate text-sm font-bold text-teal-800 underline-offset-4 hover:underline">
          {link}
        </a>
        <button onClick={() => copy(link, "تم نسخ رابط الاختبار ✓")} className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-teal-800">
          نسخ الرابط
        </button>
        <button
          onClick={toggleActive}
          disabled={busy}
          className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
            exam.isActive ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "bg-amber-100 text-amber-900 hover:bg-amber-200"
          }`}
          title="اضغط لتغيير الحالة"
        >
          {exam.isActive ? "● مفعّل — اضغط للإغلاق" : "○ مغلق — اضغط للتفعيل"}
        </button>
        {exams.length > 1 && (
          <button onClick={() => copy(`${window.location.origin}/`, "تم نسخ رابط جميع الاختبارات ✓")} className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-300">
            رابط كل الاختبارات
          </button>
        )}
      </div>

      {creating && (
        <CreateModal
          exams={exams}
          current={exam}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            onCreated(id);
          }}
        />
      )}
    </section>
  );
}

function CreateModal({
  exams,
  current,
  onClose,
  onCreated,
}: {
  exams: ExamSummary[];
  current: ExamFull;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState(current.info.grade);
  const [title, setTitle] = useState("");
  const [copy, setCopy] = useState(false);
  const [copyFrom, setCopyFrom] = useState(current.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setError("");
    if (subject.trim().length < 2) return setError("اكتب اسم المادة");
    setSaving(true);
    try {
      const res = await fetch("/api/teacher/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, grade, title, baseId: copy ? copyFrom : current.id, copyQuestions: copy }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; id?: number };
      if (!res.ok || !data.id) return setError(data.error ?? "تعذّر إنشاء الاختبار");
      onCreated(data.id);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10";

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="fade-up flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between bg-teal-800 px-5 py-4 text-white">
          <h2 className="text-lg font-extrabold">إنشاء اختبار جديد</h2>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm leading-7 text-teal-950">
            لكل اختبار أسئلته ونتائجه وشعبه ورابطه الخاص. تُنسخ بيانات المدرسة والمعلم والشعب من الاختبار الحالي ويمكنك تعديلها لاحقاً من «بيانات الاختبار».
          </p>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-slate-700">
              المادة <span className="text-rose-600">*</span>
            </label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="مثال: القرآن الكريم، لغتي، الرياضيات" className={field} autoFocus maxLength={80} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">الصف</label>
              <input value={grade} onChange={(e) => setGrade(e.target.value)} className={field} maxLength={60} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">عنوان الاختبار (اختياري)</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="يُنشأ تلقائياً إن تُرك فارغاً" className={field} maxLength={160} />
            </div>
          </div>
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <input type="radio" checked={!copy} onChange={() => setCopy(false)} /> اختبار فارغ (أضيف الأسئلة بنفسي أو أستوردها من ملف)
            </label>
            <label className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-800">
              <input type="radio" checked={copy} onChange={() => setCopy(true)} /> نسخ الأسئلة من اختبار:
              <select
                value={copyFrom}
                onChange={(e) => {
                  setCopyFrom(Number(e.target.value));
                  setCopy(true);
                }}
                className="min-w-0 rounded-lg border-2 border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold"
              >
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.subject} — {e.grade} ({e.questions} سؤال)
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700">
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-slate-100 p-4">
          <button onClick={create} disabled={saving} className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-extrabold text-white hover:bg-teal-800 disabled:opacity-60">
            {saving ? "جارٍ الإنشاء..." : "إنشاء الاختبار"}
          </button>
          <button onClick={onClose} className="rounded-xl border-2 border-slate-200 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
