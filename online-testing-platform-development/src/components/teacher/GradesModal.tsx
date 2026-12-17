"use client";

import type { GradesSort } from "./PrintViews";
import { fmt } from "./ui";

export type GradesSection = { name: string; count: number; mean: number };

/** نافذة اختيار طباعة كشف الدرجات PDF: كل شعبة في صفحة مستقلة، أو شعبة واحدة. */
export default function GradesModal({
  sections,
  totalMarks,
  sort,
  onSort,
  onPrint,
  onClose,
}: {
  sections: GradesSection[];
  totalMarks: number;
  sort: GradesSort;
  onSort: (s: GradesSort) => void;
  onPrint: (section: string | null) => void;
  onClose: () => void;
}) {
  const withResults = sections.filter((s) => s.count > 0);
  const total = withResults.reduce((a, s) => a + s.count, 0);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="fade-up flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-teal-800 px-5 py-4 text-white">
          <h2 className="text-lg font-extrabold">طباعة كشف الدرجات PDF</h2>
          <button onClick={onClose} className="rounded-full bg-white/15 px-3 py-1 text-lg leading-none hover:bg-white/25" aria-label="إغلاق">
            ×
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {withResults.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold leading-7 text-amber-900">لا توجد نتائج لطباعتها بعد في هذا الاختبار.</p>
          ) : (
            <>
              <div>
                <span className="mb-1.5 block text-sm font-bold text-slate-700">ترتيب الطلاب في الكشف</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["name", "أبجدياً (حسب الاسم)"],
                      ["score", "حسب الدرجة (الأعلى أولاً)"],
                    ] as [GradesSort, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSort(k)}
                      aria-pressed={sort === k}
                      className={`rounded-xl border-2 px-3 py-2.5 text-sm font-extrabold transition ${
                        sort === k ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-200 text-slate-600 hover:border-slate-400"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {withResults.length > 1 && (
                <button
                  onClick={() => onPrint(null)}
                  className="w-full rounded-2xl bg-teal-700 px-4 py-3.5 text-start text-white shadow-md shadow-teal-700/25 transition hover:bg-teal-800"
                >
                  <span className="block text-base font-extrabold">كل شعبة في صفحة مستقلة (ملف واحد)</span>
                  <span className="mt-0.5 block text-xs font-semibold text-teal-100">
                    {withResults.length} شعب • {total} طالباً — تبدأ كل شعبة في صفحة جديدة
                  </span>
                </button>
              )}

              <div>
                <span className="mb-1.5 block text-sm font-bold text-slate-700">{withResults.length > 1 ? "أو اطبع شعبة واحدة فقط" : "الشعبة"}</span>
                <div className="space-y-2">
                  {sections.map((s) => (
                    <button
                      key={s.name}
                      onClick={() => onPrint(s.name)}
                      disabled={s.count === 0}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border-2 border-slate-200 px-4 py-3 text-start transition hover:border-teal-500 hover:bg-teal-50/50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="text-base font-extrabold text-slate-900">شعبة {s.name}</span>
                      <span className="text-xs font-semibold text-slate-500">
                        {s.count === 0 ? (
                          "لا توجد نتائج"
                        ) : (
                          <>
                            {s.count} طالباً • المتوسط <span className="ltr-num">{fmt(s.mean)}/{totalMarks}</span>
                          </>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs leading-6 text-slate-500">
                ستفتح نافذة الطباعة: اختر <b>حفظ كـ PDF</b> وحجم الورق <b>A4</b>، وفعّل «رسومات الخلفية» لتظهر الألوان.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
