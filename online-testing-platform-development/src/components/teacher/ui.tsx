import type { ReactNode } from "react";
import { gradeOf, type Analysis } from "@/lib/analysis";

export function fmt(n: number, d = 1): string {
  if (!Number.isFinite(n)) return "—";
  const s = n.toFixed(d);
  return d > 0 ? s.replace(/\.0+$/, "") : s;
}

export function pctColor(p: number): string {
  if (p >= 80) return "#059669";
  if (p >= 50) return "#d97706";
  return "#dc2626";
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function Frac({ a, b }: { a: number | string; b: number | string }) {
  return (
    <span className="ltr-num">
      {a}/{b}
    </span>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`avoid-break rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h3 className="text-base font-extrabold text-slate-900">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  sub,
  color = "#0f766e",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
}) {
  return (
    <div className="avoid-break rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-extrabold leading-none" style={{ color }}>
        {value}
      </div>
      {sub && <div className="mt-1.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function HBar({ percent, color, height = 10 }: { percent: number; color?: string; height?: number }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="w-full overflow-hidden rounded-full bg-slate-100" style={{ height }}>
      <div className="h-full rounded-full" style={{ width: `${p}%`, background: color ?? pctColor(p) }} />
    </div>
  );
}

export function Badge({ children, color, bg }: { children: ReactNode; color: string; bg: string }) {
  return (
    <span className="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: bg }}>
      {children}
    </span>
  );
}

export function GradeBadge({ percent }: { percent: number }) {
  const g = gradeOf(percent);
  return (
    <Badge color={g.color} bg={g.bg}>
      {g.label}
    </Badge>
  );
}

export function LevelBadge({ level, label }: { level: "easy" | "medium" | "hard"; label: string }) {
  const map = {
    easy: { color: "#047857", bg: "#d1fae5" },
    medium: { color: "#b45309", bg: "#fef3c7" },
    hard: { color: "#b91c1c", bg: "#fee2e2" },
  } as const;
  return (
    <Badge color={map[level].color} bg={map[level].bg}>
      {label}
    </Badge>
  );
}

/** رسم أعمدة لتوزيع الدرجات من 0 إلى 20 */
export function DistributionChart({ distribution, height = 130 }: { distribution: number[]; height?: number }) {
  const max = Math.max(1, ...distribution);
  const total = Math.max(1, distribution.length - 1);
  const everyLabel = total <= 30 ? 1 : total <= 60 ? 2 : 5;
  return (
    <div dir="ltr">
      <div className="flex items-end gap-[2px]" style={{ height }}>
        {distribution.map((count, score) => {
          const g = gradeOf((score / total) * 100);
          const h = count === 0 ? 2 : Math.max(6, (count / max) * (height - 18));
          return (
            <div key={score} className="flex min-w-0 flex-1 flex-col items-center justify-end" title={`${score} درجة: ${count} طالب`}>
              <span className="mb-0.5 text-[10px] font-bold text-slate-600">{count > 0 ? count : ""}</span>
              <div className="w-full rounded-t-md" style={{ height: h, background: count === 0 ? "#e2e8f0" : g.color }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-[2px]">
        {distribution.map((_, score) => (
          <span key={score} className="min-w-0 flex-1 overflow-hidden text-center text-[9px] font-semibold text-slate-500 sm:text-[10px]">
            {score % everyLabel === 0 ? score : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TopicBars({ topics }: { topics: Analysis["topics"] }) {
  return (
    <div className="space-y-3">
      {topics.map((t) => (
        <div key={t.label}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-bold text-slate-800">
              {t.label} <span className="text-xs font-normal text-slate-400">({t.questions} أسئلة)</span>
            </span>
            <span className="font-extrabold" style={{ color: pctColor(t.percent) }}>
              {fmt(t.percent, 0)}٪
            </span>
          </div>
          <HBar percent={t.percent} />
        </div>
      ))}
    </div>
  );
}

export function BandBars({ bands }: { bands: Analysis["bands"] }) {
  return (
    <div className="space-y-2.5">
      {bands.map(({ band, count, percent }) => (
        <div key={band.id} className="flex items-center gap-3">
          <span className="w-24 shrink-0 text-sm font-bold" style={{ color: band.color }}>
            {band.label}
          </span>
          <div className="flex-1">
            <HBar percent={percent} color={band.color} height={12} />
          </div>
          <span className="w-16 shrink-0 text-end text-xs font-semibold text-slate-600">
            {count} <span className="text-slate-400">({fmt(percent, 0)}٪)</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-2xl font-extrabold text-slate-400">؟</div>
      <h3 className="text-lg font-extrabold text-slate-800">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm leading-7 text-slate-500">{text}</p>
    </div>
  );
}
