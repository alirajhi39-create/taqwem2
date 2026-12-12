"use client";

import { formatDuration, type Analysis } from "@/lib/analysis";
import { BandBars, Card, DistributionChart, EmptyState, Frac, HBar, StatCard, TopicBars, fmt, pctColor } from "./ui";

export default function OverviewTab({ a, all }: { a: Analysis; all: Analysis }) {
  if (a.n === 0) {
    return (
      <EmptyState
        title="لا توجد نتائج بعد"
        text="شارك رابط الاختبار مع الطلاب. بمجرد أن يرسل أي طالب إجاباته ستظهر النتائج والتحليل هنا مباشرة."
      />
    );
  }

  const meanPct = a.totalMarks ? (a.mean / a.totalMarks) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <StatCard label="عدد الطلاب" value={a.n} sub={`${a.sections.map((s) => `${s.section}: ${s.count}`).join(" • ")}`} />
        <StatCard
          label="المتوسط"
          value={<Frac a={fmt(a.mean)} b={a.totalMarks} />}
          sub={`${fmt(meanPct, 0)}٪ • الوسيط ${fmt(a.median)}`}
          color={pctColor(meanPct)}
        />
        <StatCard label="أعلى درجة" value={a.max} color="#059669" sub={`من ${a.totalMarks}`} />
        <StatCard label="أدنى درجة" value={a.min} color="#dc2626" sub={`من ${a.totalMarks}`} />
        <StatCard label="نسبة النجاح" value={`${fmt(a.passRate, 0)}٪`} color={pctColor(a.passRate)} sub={`${a.passMarks} درجات فأكثر`} />
        <StatCard
          label="ثبات الاختبار (α)"
          value={a.alpha === null ? "—" : a.alpha}
          color="#6d28d9"
          sub={a.alpha === null ? "يحتاج 5 طلاب على الأقل" : `ثبات ${a.reliabilityLabel}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="توزيع الدرجات">
          <DistributionChart distribution={a.distribution} />
          <p className="mt-2 text-xs text-slate-500">
            الانحراف المعياري: {fmt(a.std, 2)} • متوسط زمن الحل: {formatDuration(a.avgDuration)}
          </p>
        </Card>

        <Card title="مستويات التحصيل">
          <BandBars bands={a.bands} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="الأداء حسب المحاور">
          <TopicBars topics={a.topics} />
        </Card>

        <Card title="الأداء حسب الأسئلة الرئيسية">
          <div className="space-y-4">
            {a.partMeans.map((p) => {
              const pct = p.max ? (p.mean / p.max) * 100 : 0;
              return (
                <div key={p.part}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-bold text-slate-800">السؤال {p.ordinal}</span>
                    <span className="font-extrabold" style={{ color: pctColor(pct) }}>
                      <Frac a={fmt(p.mean)} b={p.max} /> • {fmt(pct, 0)}٪
                    </span>
                  </div>
                  <HBar percent={pct} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card title="مقارنة الشعب">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 text-start">الشعبة</th>
                <th className="py-2 text-center">الطلاب</th>
                <th className="py-2 text-center">المتوسط</th>
                <th className="py-2 text-center">الأعلى</th>
                <th className="py-2 text-center">الأدنى</th>
                <th className="py-2 text-center">النجاح</th>
                {all.partMeans.map((p) => (
                  <th key={p.part} className="py-2 text-center">
                    {p.ordinal} ({p.max})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {all.sections.map((s) => (
                <tr key={s.section} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 font-extrabold text-teal-800">شعبة {s.section}</td>
                  <td className="py-2.5 text-center">{s.count}</td>
                  <td className="py-2.5 text-center font-bold">{s.count ? fmt(s.mean) : "—"}</td>
                  <td className="py-2.5 text-center">{s.count ? s.max : "—"}</td>
                  <td className="py-2.5 text-center">{s.count ? s.min : "—"}</td>
                  <td className="py-2.5 text-center">{s.count ? `${fmt(s.passRate, 0)}٪` : "—"}</td>
                  {s.parts.map((v, i) => (
                    <td key={i} className="py-2.5 text-center">
                      {s.count ? fmt(v) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="التوصيات التربوية المقترحة">
        <ul className="space-y-2.5">
          {a.recommendations.map((r, i) => (
            <li key={i} className="flex gap-2.5 rounded-xl bg-teal-50/70 px-3.5 py-2.5 text-sm leading-7 text-slate-800">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`طلاب يحتاجون دعماً (${a.needSupport.length})`}>
          {a.needSupport.length === 0 ? (
            <p className="text-sm text-slate-500">لا يوجد طلاب دون درجة النجاح</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {a.needSupport.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-semibold text-slate-800">
                    {s.name} <span className="text-xs text-slate-400">({s.section})</span>
                  </span>
                  <span className="font-extrabold text-rose-600">
                    <Frac a={s.total} b={a.totalMarks} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`المتفوقون 90٪ فأكثر (${a.top.length})`}>
          {a.top.length === 0 ? (
            <p className="text-sm text-slate-500">لا يوجد طلاب بلغوا 90٪ بعد.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {a.top.map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-semibold text-slate-800">
                    {s.name} <span className="text-xs text-slate-400">({s.section})</span>
                  </span>
                  <span className="font-extrabold text-emerald-600">
                    <Frac a={s.total} b={a.totalMarks} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
