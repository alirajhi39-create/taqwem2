"use client";

import { useState } from "react";
import type { Scored } from "@/lib/analysis";

/** تعديل اسم الطالب وشعبته (الإجابات والدرجة لا تتغير). */
export default function EditStudentModal({
  student,
  sections,
  onClose,
  onSaved,
}: {
  student: Scored;
  sections: string[];
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState(student.name);
  const [section, setSection] = useState(student.section);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // الشعب المتاحة + شعبة الطالب الحالية (قد تكون شعبة قديمة محذوفة من الاختبار)
  const options = sections.includes(student.section) ? sections : [student.section, ...sections];
  const dirty = name.replace(/\s+/g, " ").trim() !== student.name || section !== student.section;

  async function save() {
    setError("");
    if (name.replace(/\s+/g, " ").trim().length < 3) return setError("اكتب اسم الطالب كاملاً");
    setSaving(true);
    try {
      const res = await fetch(`/api/teacher/submissions/${student.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, section }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; name?: string };
      if (!res.ok) return setError(data.error ?? "تعذّر حفظ التعديل");
      onSaved(data.name ?? name);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10";

  return (
    <div className="no-print fixed inset-0 z-[55] flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="fade-up flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between bg-teal-800 px-5 py-4 text-white">
          <h2 className="text-lg font-extrabold">تعديل بيانات الطالب</h2>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>

        <form
          className="space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty && !saving) void save();
          }}
        >
          <div>
            <label htmlFor="edit-name" className="mb-1.5 block text-sm font-bold text-slate-700">
              اسم الطالب
            </label>
            <input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} className={field} maxLength={80} autoFocus autoComplete="off" />
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-bold text-slate-700">الشعبة</span>
            <div className="flex flex-wrap gap-2">
              {options.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSection(s)}
                  aria-pressed={section === s}
                  className={`min-w-[4.5rem] rounded-xl border-2 px-4 py-2.5 text-base font-extrabold transition ${
                    section === s ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs leading-6 text-slate-500">
            التعديل يغيّر الاسم والشعبة فقط، أما الإجابات والدرجة فتبقى كما هي. سيُحدَّث التحليل ومقارنة الشعب تلقائياً.
          </p>

          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-bold leading-7 text-rose-700">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!dirty || saving}
              className="flex-1 rounded-xl bg-teal-700 px-4 py-3 font-extrabold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? "جارٍ الحفظ..." : "حفظ التعديل"}
            </button>
            <button type="button" onClick={onClose} className="rounded-xl border-2 border-slate-200 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50">
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
