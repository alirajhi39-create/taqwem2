import type { ExamInfo } from "@/lib/exam";

export function BookIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
      <path d="M24 12c-4-3-9-4-15-4v26c6 0 11 1 15 4 4-3 9-4 15-4V8c-6 0-11 1-15 4Z" fill="#ccfbf1" stroke="#0f766e" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 12v26" stroke="#0f766e" strokeWidth="2.2" />
      <path d="M14 16c2 0 4 .3 6 1M14 22c2 0 4 .3 6 1M14 28c2 0 4 .3 6 1" stroke="#0f766e" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M34 16c-2 0-4 .3-6 1M34 22c-2 0-4 .3-6 1M34 28c-2 0-4 .3-6 1" stroke="#0f766e" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** ترويسة رسمية شبيهة بورقة الاختبار الورقية. */
export function SchoolHeader({ info, compact = false }: { info: ExamInfo; compact?: boolean }) {
  return (
    <header className="rounded-2xl border border-teal-800/20 bg-white px-4 py-4 shadow-sm sm:px-6">
      <div className="grid grid-cols-2 items-center gap-x-3 gap-y-2 text-[12px] leading-6 sm:grid-cols-3 sm:text-sm">
        <div className="font-bold text-slate-800">
          <div>{info.country}</div>
          <div>{info.ministry}</div>
          <div className="text-teal-800">{info.school}</div>
        </div>
        <div className="order-first col-span-2 flex flex-col items-center justify-center sm:order-none sm:col-span-1">
          <BookIcon className={compact ? "h-9 w-9" : "h-12 w-12 sm:h-14 sm:w-14"} />
          <span className="mt-0.5 text-[10px] font-semibold text-teal-800 sm:text-xs">التعليم الإلكتروني</span>
        </div>
        <div className="text-slate-600">
          <div>
            <b className="text-slate-800">المادة:</b> {info.subject}
          </div>
          <div>
            <b className="text-slate-800">الصف:</b> {info.grade}
          </div>
          <div>
            <b className="text-slate-800">العام الدراسي:</b> {info.year}
          </div>
        </div>
      </div>
    </header>
  );
}
