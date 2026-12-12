"use client";

import { useState } from "react";
import { MAX_SECTIONS, type ExamFull, type ExamInfo } from "@/lib/exam";
import { Card } from "./ui";

const FIELDS: { key: Exclude<keyof ExamInfo, "sections">; label: string; hint?: string; required?: boolean }[] = [
  { key: "examTitle", label: "عنوان الاختبار", hint: "يظهر في أعلى صفحة الاختبار والتقارير", required: true },
  { key: "school", label: "اسم المدرسة", required: true },
  { key: "subject", label: "المادة", required: true },
  { key: "grade", label: "الصف", hint: "مثل: الثالث", required: true },
  { key: "year", label: "العام الدراسي", hint: "مثل: ١٤٤٨هـ" },
  { key: "teacher", label: "معلم المادة", required: true },
  { key: "country", label: "الدولة / الجهة العليا", hint: "السطر الأول في ترويسة الاختبار" },
  { key: "ministry", label: "الوزارة / الإدارة", hint: "السطر الثاني في الترويسة" },
];

export default function InfoTab({
  exam,
  onSaved,
  onDeleted,
  notify,
}: {
  exam: ExamFull;
  onSaved: () => void;
  onDeleted: () => void;
  notify: (msg: string) => void;
}) {
  const info = exam.info;
  const [slug, setSlug] = useState(exam.slug);
  const [slugMsg, setSlugMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState<ExamInfo>({ ...info, sections: [...info.sections] });
  const [newSection, setNewSection] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dirty = JSON.stringify(form) !== JSON.stringify(info);

  function addSection() {
    const v = newSection.replace(/\s+/g, " ").trim().slice(0, 14);
    if (!v) return;
    if (form.sections.includes(v)) {
      setError("هذه الشعبة موجودة مسبقاً");
      return;
    }
    if (form.sections.length >= MAX_SECTIONS) {
      setError(`الحد الأقصى ${MAX_SECTIONS} شعبة`);
      return;
    }
    setError("");
    setForm((f) => ({ ...f, sections: [...f.sections, v] }));
    setNewSection("");
  }

  async function save() {
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/teacher/info", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, examId: exam.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر الحفظ");
        return;
      }
      notify("تم حفظ بيانات الاختبار ✓");
      onSaved();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  }

  async function saveSlug() {
    setSlugMsg(null);
    const res = await fetch(`/api/teacher/exams/${exam.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return setSlugMsg({ ok: false, text: data.error ?? "تعذّر الحفظ" });
    setSlugMsg({ ok: true, text: "تم تغيير الرابط ✓ (الرابط القديم لن يعمل)" });
    onSaved();
  }

  async function removeExam() {
    if (!window.confirm(`حذف اختبار «${exam.info.subject}» نهائياً مع جميع أسئلته ونتائج طلابه؟ لا يمكن التراجع.`)) return;
    const res = await fetch(`/api/teacher/exams/${exam.id}`, { method: "DELETE" });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return notify(data.error ?? "تعذّر الحذف");
    notify("تم حذف الاختبار");
    onDeleted();
  }

  const input =
    "w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10";

  return (
    <div className="space-y-4">
      <Card title="بيانات المدرسة والاختبار">
        <p className="mb-4 text-sm leading-7 text-slate-600">
          تظهر هذه البيانات في ترويسة صفحة الاختبار للطلاب، وفي لوحة المعلم، وفي جميع التقارير المطبوعة وملفات PDF.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.key === "examTitle" ? "sm:col-span-2" : ""}>
              <label className="mb-1.5 block text-sm font-bold text-slate-700">
                {f.label} {f.required && <span className="text-rose-600">*</span>}
              </label>
              <input
                value={form[f.key]}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                className={input}
                maxLength={160}
              />
              {f.hint && <p className="mt-1 text-xs text-slate-400">{f.hint}</p>}
            </div>
          ))}
        </div>
      </Card>

      <Card title="رابط الاختبار">
        <p className="mb-3 text-sm leading-7 text-slate-600">
          لكل اختبار رابط خاص يعطيه المعلم لطلاب هذه المادة. يمكنك تخصيص آخر الرابط (أحرف إنجليزية صغيرة وأرقام وشرطة).
        </p>
        <div dir="ltr" className="flex max-w-xl flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-400">/e/</span>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            className={input + " !w-auto min-w-[12rem] flex-1 text-start"}
            maxLength={40}
          />
          <button
            type="button"
            onClick={saveSlug}
            disabled={slug === exam.slug}
            className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-teal-800 disabled:opacity-40"
          >
            حفظ الرابط
          </button>
        </div>
        {slugMsg && <p className={`mt-2 text-sm font-bold ${slugMsg.ok ? "text-emerald-700" : "text-rose-700"}`}>{slugMsg.text}</p>}
      </Card>

      <Card title="الشعب">
        <p className="mb-3 text-sm leading-7 text-slate-600">
          الشعب التي يختار منها الطالب قبل بدء الاختبار (مثل: أ، ب، ج، أو 1، 2، 3). ويمكنك حذف أي شعبة أو إضافة شعب جديدة.
        </p>
        <div className="flex flex-wrap gap-2">
          {form.sections.map((s) => (
            <span key={s} className="inline-flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-sm font-extrabold text-teal-900 ring-1 ring-teal-200">
              شعبة {s}
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, sections: f.sections.filter((x) => x !== s) }))}
                disabled={form.sections.length <= 1}
                aria-label={`حذف شعبة ${s}`}
                className="grid h-5 w-5 place-items-center rounded-full bg-teal-200/70 text-xs leading-none text-teal-900 hover:bg-rose-200 hover:text-rose-800 disabled:opacity-30"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="mt-3 flex max-w-sm gap-2">
          <input
            value={newSection}
            onChange={(e) => setNewSection(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSection();
              }
            }}
            placeholder="اسم الشعبة الجديدة"
            className={input}
            maxLength={14}
          />
          <button type="button" onClick={addSection} className="shrink-0 rounded-xl bg-teal-700 px-4 font-extrabold text-white hover:bg-teal-800">
            إضافة
          </button>
        </div>
        <p className="mt-2 text-xs leading-6 text-slate-400">
          عند حذف شعبة أو تغيير اسمها تبقى نتائج طلابها القديمة في لوحة المعلم كما هي.
        </p>
      </Card>

      <Card title="حذف الاختبار">
        <p className="mb-3 text-sm leading-7 text-slate-600">
          يحذف هذا الاختبار مع كل أسئلته ونتائج طلابه نهائياً. (إن أردت فقط إيقاف استقبال الإجابات فاستخدم زر «إغلاق» في أعلى الصفحة.)
        </p>
        <button type="button" onClick={removeExam} className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
          حذف هذا الاختبار نهائياً
        </button>
      </Card>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow-lg ring-1 ring-slate-200">
        <button
          onClick={save}
          disabled={!dirty || saving}
          className="rounded-xl bg-teal-700 px-6 py-2.5 font-extrabold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "جارٍ الحفظ..." : "حفظ البيانات"}
        </button>
        {dirty && !saving && <span className="text-sm font-semibold text-amber-700">لديك تعديلات غير محفوظة</span>}
        {error && <span className="text-sm font-bold text-rose-700">{error}</span>}
      </div>
    </div>
  );
}
