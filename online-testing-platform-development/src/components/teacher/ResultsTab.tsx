"use client";

import { useMemo, useState } from "react";
import { formatDuration, type Scored } from "@/lib/analysis";
import type { Part } from "@/lib/exam";
import { EmptyState, Frac, GradeBadge, fmtDate, pctColor } from "./ui";

type SortKey = "time" | "name" | "total";

export default function ResultsTab({
  scored,
  parts,
  totalMarks,
  onView,
  onGrades,
  onEdit,
  onPrint,
  onDelete,
}: {
  scored: Scored[];
  parts: Part[];
  totalMarks: number;
  onView: (s: Scored) => void;
  onGrades: () => void;
  onEdit: (s: Scored) => void;
  onPrint: (s: Scored) => void;
  onDelete: (s: Scored) => void;
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("time");
  const [desc, setDesc] = useState(true);

  const rows = useMemo(() => {
    const q = search.trim();
    const list = q ? scored.filter((s) => s.name.includes(q)) : [...scored];
    list.sort((a, b) => {
      let r = 0;
      if (sortKey === "name") r = a.name.localeCompare(b.name, "ar");
      else if (sortKey === "total") r = a.total - b.total;
      else r = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return desc ? -r : r;
    });
    return list;
  }, [scored, search, sortKey, desc]);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setDesc((d) => !d);
    else {
      setSortKey(k);
      setDesc(k !== "name");
    }
  }

  if (scored.length === 0) {
    return <EmptyState title="لا توجد نتائج" text="لم يرسل أي طالب اختباره بعد ضمن هذا الفلتر." />;
  }

  const arrow = (k: SortKey) => (sortKey === k ? (desc ? " ▼" : " ▲") : "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث باسم الطالب"
          className="min-w-0 flex-1 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-teal-600"
        />
        <span className="text-sm font-semibold text-slate-500">{rows.length} نتيجة</span>
        <button onClick={onGrades} className="rounded-xl border-2 border-teal-700 px-3 py-2 text-xs font-extrabold text-teal-800 hover:bg-teal-50">
          كشف الدرجات PDF
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="px-3 py-3 text-center">#</th>
              <th className="cursor-pointer px-3 py-3 text-start" onClick={() => toggleSort("name")}>
                اسم الطالب{arrow("name")}
              </th>
              <th className="px-3 py-3 text-center">الشعبة</th>
              {parts.map((p) => (
                <th key={p.part} className="px-3 py-3 text-center">
                  {p.ordinal} ({p.marks})
                </th>
              ))}
              <th className="cursor-pointer px-3 py-3 text-center" onClick={() => toggleSort("total")}>
                المجموع{arrow("total")}
              </th>
              <th className="px-3 py-3 text-center">التقدير</th>
              <th className="px-3 py-3 text-center">الزمن</th>
              <th className="cursor-pointer px-3 py-3 text-center" onClick={() => toggleSort("time")}>
                وقت التسليم{arrow("time")}
              </th>
              <th className="px-3 py-3 text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id} className="border-t border-slate-100 hover:bg-teal-50/40">
                <td className="px-3 py-2.5 text-center text-slate-400">{i + 1}</td>
                <td className="px-3 py-2.5 font-bold text-slate-900">
                  {s.name}
                  {s.unanswered > 0 && (
                    <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">{s.unanswered} بدون إجابة</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-teal-800">{s.section}</td>
                {parts.map((p) => (
                  <td key={p.part} className="px-3 py-2.5 text-center">
                    {s.partEarned[p.part] ?? 0}
                  </td>
                ))}
                <td className="px-3 py-2.5 text-center text-base font-extrabold" style={{ color: pctColor(s.percent) }}>
                  <Frac a={s.total} b={totalMarks} />
                </td>
                <td className="px-3 py-2.5 text-center">
                  <GradeBadge percent={s.percent} />
                </td>
                <td className="px-3 py-2.5 text-center text-xs text-slate-500">{formatDuration(s.durationSeconds)}</td>
                <td className="px-3 py-2.5 text-center text-xs text-slate-500">
                  <span className="ltr-num">{fmtDate(s.createdAt)}</span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => onView(s)} className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100">
                      تفاصيل
                    </button>
                    <button onClick={() => onEdit(s)} title="تعديل الاسم والشعبة" className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">
                      تعديل
                    </button>
                    <button onClick={() => onPrint(s)} title="طباعة تقرير الطالب" className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200">
                      طباعة
                    </button>
                    <button onClick={() => onDelete(s)} title="حذف" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100">
                      حذف
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
