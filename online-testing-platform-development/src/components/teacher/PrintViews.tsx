import { formatDuration, type Analysis, type Scored } from "@/lib/analysis";
import { answerLabel, correctLabel, type ExamFull, type ExamInfo } from "@/lib/exam";
import { BandBars, DistributionChart, TopicBars, fmt, fmtDate } from "./ui";

function PrintHeader({ title, subtitle, info }: { title: string; subtitle?: string; info: ExamInfo }) {
  const today = fmtDate(new Date().toISOString());
  return (
    <div className="mb-3">
      <div className="grid grid-cols-3 items-center gap-2 rounded-lg border-2 border-slate-800 px-4 py-2 text-[11px] leading-6">
        <div className="font-bold">
          <div>{info.country}</div>
          <div>{info.ministry}</div>
          <div>{info.school}</div>
        </div>
        <div className="text-center">
          <div className="text-base font-extrabold">{title}</div>
          {subtitle && <div className="text-[11px] text-slate-600">{subtitle}</div>}
        </div>
        <div>
          <div>
            <b>المادة:</b> {info.subject}
          </div>
          <div>
            <b>الصف:</b> {info.grade} &nbsp; <b>العام:</b> {info.year}
          </div>
          <div>
            <b>التاريخ:</b> <span className="ltr-num">{today}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SignatureBlock({ teacher }: { teacher: string }) {
  return (
    <div className="avoid-break mt-8 grid grid-cols-3 gap-6 text-center text-[11px]">
      <div>
        <div className="font-bold">معلم المادة</div>
        <div className="mt-1">{teacher}</div>
        <div className="mt-6 border-t border-slate-400 pt-1 text-slate-500">التوقيع</div>
      </div>
      <div>
        <div className="font-bold">وكيل شؤون الطلاب / المرشد</div>
        <div className="mt-7 border-t border-slate-400 pt-1 text-slate-500">التوقيع</div>
      </div>
      <div>
        <div className="font-bold">مدير المدرسة</div>
        <div className="mt-7 border-t border-slate-400 pt-1 text-slate-500">التوقيع</div>
      </div>
    </div>
  );
}

const th = "border border-slate-400 bg-slate-100 px-2 py-1.5 text-center text-[11px] font-bold";
const td = "border border-slate-300 px-2 py-1.5 text-center text-[11px]";

export function PrintReport({
  a,
  all,
  scored,
  exam,
  filterLabel,
}: {
  a: Analysis;
  all: Analysis;
  scored: Scored[];
  exam: ExamFull;
  filterLabel: string;
}) {
  const ordered = [...scored].sort((x, y) => y.total - x.total || x.name.localeCompare(y.name, "ar"));
  // مع كثرة الأقسام نختصر عناوين الأعمدة (س1، س2...) حتى لا تنكسر الحروف في الأعمدة الضيقة
  const compact = exam.parts.length > 4;
  const partLabel = (ordinal: string, i: number) => (compact ? `س${i + 1}` : ordinal);

  return (
    <div className="text-[12px] text-slate-900">
      <PrintHeader title="تقرير تحليل نتائج الاختبار" subtitle={`${exam.info.examTitle} — ${filterLabel}`} info={exam.info} />

      {a.n === 0 ? (
        <p className="py-10 text-center text-base">لا توجد نتائج لعرضها.</p>
      ) : (
        <>
          <table className="avoid-break mb-3 w-full">
            <tbody>
              <tr>
                {[
                  ["عدد الطلاب", a.n],
                  ["المتوسط", `${fmt(a.mean)} / ${a.totalMarks}`],
                  ["الوسيط", fmt(a.median)],
                  ["أعلى درجة", a.max],
                  ["أدنى درجة", a.min],
                  ["نسبة النجاح", `${fmt(a.passRate, 0)}٪`],
                  ["الانحراف المعياري", fmt(a.std, 2)],
                  ["ثبات الاختبار (α)", a.alpha === null ? "—" : `${a.alpha} (${a.reliabilityLabel})`],
                ].map(([l, v]) => (
                  <td key={String(l)} className="border border-slate-400 px-2 py-2 text-center align-top">
                    <div className="text-[10px] text-slate-500">{l}</div>
                    <div className="mt-0.5 text-sm font-extrabold">
                      <span className="ltr-num">{v}</span>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          <div className="mb-3 grid grid-cols-1 gap-4 min-[600px]:grid-cols-2">
            <div className="avoid-break">
              <h4 className="mb-1 text-[12px] font-extrabold">مقارنة الشعب</h4>
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>الشعبة</th>
                    <th className={th}>الطلاب</th>
                    <th className={th}>المتوسط</th>
                    <th className={th}>الأعلى</th>
                    <th className={th}>الأدنى</th>
                    <th className={th}>النجاح</th>
                  </tr>
                </thead>
                <tbody>
                  {all.sections.map((s) => (
                    <tr key={s.section}>
                      <td className={td + " font-bold"}>{s.section}</td>
                      <td className={td}>{s.count}</td>
                      <td className={td}>{s.count ? fmt(s.mean) : "—"}</td>
                      <td className={td}>{s.count ? s.max : "—"}</td>
                      <td className={td}>{s.count ? s.min : "—"}</td>
                      <td className={td}>{s.count ? `${fmt(s.passRate, 0)}٪` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <h4 className="mb-1 mt-3 text-[12px] font-extrabold">متوسط الأسئلة الرئيسية</h4>
              <table className="w-full">
                <thead>
                  <tr>
                    {a.partMeans.map((p, i) => (
                      <th key={p.part} className={th}>
                        {compact ? `س${i + 1}` : `السؤال ${p.ordinal}`} ({p.max})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {a.partMeans.map((p) => (
                      <td key={p.part} className={td}>
                        {fmt(p.mean)} ({fmt(p.max ? (p.mean / p.max) * 100 : 0, 0)}٪)
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="avoid-break">
              <h4 className="mb-1 text-[12px] font-extrabold">مستويات التحصيل</h4>
              <BandBars bands={a.bands} />
            </div>
          </div>

          <div className="mb-3 grid grid-cols-1 gap-4 min-[600px]:grid-cols-2">
            <div className="avoid-break">
              <h4 className="mb-1 text-[12px] font-extrabold">توزيع الدرجات</h4>
              <DistributionChart distribution={a.distribution} height={110} />
            </div>
            <div className="avoid-break">
              <h4 className="mb-1 text-[12px] font-extrabold">الأداء حسب المحاور</h4>
              <TopicBars topics={a.topics} />
            </div>
          </div>

          <div className="avoid-break mb-3">
            <h4 className="mb-1 text-[12px] font-extrabold">التوصيات التربوية</h4>
            <ol className="list-decimal space-y-1 ps-5 text-[11px] leading-6">
              {a.recommendations.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ol>
          </div>

          <div className="page-break" />
          <PrintHeader title="تحليل فقرات الاختبار" subtitle={`${exam.info.examTitle} — ${filterLabel}`} info={exam.info} />
          <table className="w-full">
            <thead>
              <tr>
                <th className={th + " w-[7%]"}>م</th>
                <th className={th + " w-[34%]"}>السؤال</th>
                <th className={th + " w-[24%]"}>الإجابة الصحيحة</th>
                <th className={th + " w-[9%]"}>الدرجة الكاملة</th>
                <th className={th + " w-[8%]"}>النسبة</th>
                <th className={th + " w-[9%]"}>المستوى</th>
                <th className={th + " w-[9%]"}>التمييز</th>
              </tr>
            </thead>
            <tbody>
              {a.questions.map((s) => {
                const q = s.q;
                return (
                  <tr key={q.id}>
                    <td className={td + " font-bold"}>
                      <span className="ltr-num">{q.label}</span>
                    </td>
                    <td className={td + " text-start"}>{q.kind === "blanks" ? "أكمل: " + answerLabel(q, q.answer as string[]) : q.text}</td>
                    <td className={td + " text-start"}>{correctLabel(q)}</td>
                    <td className={td}>
                      {s.correct}/{s.n}
                    </td>
                    <td className={td + " font-bold"}>{fmt(s.pCorrect, 0)}٪</td>
                    <td className={td}>{s.levelLabel}</td>
                    <td className={td}>{s.discrimination === null ? "—" : fmt(s.discrimination, 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="page-break" />
          <PrintHeader title="كشف درجات الطلاب" subtitle={`${exam.info.examTitle} — ${filterLabel}`} info={exam.info} />
          <table className="w-full">
            <thead>
              <tr>
                <th className={th} style={{ width: "5%" }}>م</th>
                <th className={th} style={{ width: "26%" }}>اسم الطالب</th>
                <th className={th} style={{ width: "7%" }}>الشعبة</th>
                {exam.parts.map((p, i) => (
                  <th key={p.part} className={th} style={{ width: `${(34 / Math.max(1, exam.parts.length)).toFixed(2)}%` }}>
                    {partLabel(p.ordinal, i)} ({p.marks})
                  </th>
                ))}
                <th className={th} style={{ width: "10%" }}>المجموع ({exam.totalMarks})</th>
                <th className={th} style={{ width: "7%" }}>٪</th>
                <th className={th} style={{ width: "11%" }}>التقدير</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((s, i) => (
                <tr key={s.id}>
                  <td className={td}>{i + 1}</td>
                  <td className={td + " text-start font-semibold"}>{s.name}</td>
                  <td className={td}>{s.section}</td>
                  {exam.parts.map((p) => (
                    <td key={p.part} className={td}>
                      {s.partEarned[p.part] ?? 0}
                    </td>
                  ))}
                  <td className={td + " font-extrabold"}>{s.total}</td>
                  <td className={td}>{fmt(s.percent, 0)}٪</td>
                  <td className={td}>{s.grade.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <SignatureBlock teacher={exam.info.teacher} />
        </>
      )}
    </div>
  );
}

export function PrintStudent({ s, exam }: { s: Scored; exam: ExamFull }) {
  return (
    <div className="text-[12px] text-slate-900">
      <PrintHeader title="تقرير نتيجة الطالب" subtitle={exam.info.examTitle} info={exam.info} />

      <table className="avoid-break mb-3 w-full">
        <tbody>
          <tr>
            <td className="border border-slate-400 px-3 py-2">
              <b>اسم الطالب:</b> {s.name}
            </td>
            <td className="border border-slate-400 px-3 py-2">
              <b>الشعبة:</b> {s.section}
            </td>
            <td className="border border-slate-400 px-3 py-2">
              <b>التقدير:</b> {s.grade.label} ({fmt(s.percent, 0)}٪)
            </td>
          </tr>
          <tr>
            <td className="border border-slate-400 px-3 py-2" colSpan={2}>
              <b>وقت التسليم:</b> <span className="ltr-num">{fmtDate(s.createdAt)}</span>
            </td>
            <td className="border border-slate-400 px-3 py-2">
              <b>زمن الحل:</b> {formatDuration(s.durationSeconds)}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="avoid-break mb-4 w-full">
        <thead>
          <tr>
            <th className={th}>السؤال</th>
            <th className={th}>الدرجة الكاملة</th>
            <th className={th}>الدرجة المستحقة</th>
          </tr>
        </thead>
        <tbody>
          {exam.parts.map((p) => (
            <tr key={p.part}>
              <td className={td + " font-bold"}>السؤال {p.ordinal}</td>
              <td className={td}>{p.marks}</td>
              <td className={td + " font-bold"}>{s.partEarned[p.part] ?? 0}</td>
            </tr>
          ))}
          <tr className="bg-slate-100">
            <td className={td + " font-extrabold"}>المجموع</td>
            <td className={td + " font-extrabold"}>{exam.totalMarks}</td>
            <td className={td + " text-sm font-extrabold"}>{s.total}</td>
          </tr>
        </tbody>
      </table>

      <h4 className="mb-1 text-[12px] font-extrabold">تفصيل الإجابات</h4>
      <table className="w-full">
        <thead>
          <tr>
            <th className={th + " w-[7%]"}>م</th>
            <th className={th + " w-[33%]"}>السؤال</th>
            <th className={th + " w-[24%]"}>إجابة الطالب</th>
            <th className={th + " w-[24%]"}>الإجابة الصحيحة</th>
            <th className={th + " w-[12%]"}>الدرجة</th>
          </tr>
        </thead>
        <tbody>
          {exam.questions.map((q) => {
            const e = s.earned[q.id] ?? 0;
            const full = e === q.points;
            const partial = e > 0 && !full;
            return (
              <tr key={q.id} style={{ background: full ? "#f0fdf4" : partial ? "#fffbeb" : "#fef2f2" }}>
                <td className={td + " font-bold"}>
                  <span className="ltr-num">{q.label}</span>
                </td>
                <td className={td + " text-start"}>{q.kind === "blanks" ? "أكمل الفراغات" : q.text}</td>
                <td className={td + " text-start"}>{answerLabel(q, s.answers[String(q.id)])}</td>
                <td className={td + " text-start"}>{correctLabel(q)}</td>
                <td className={td + " font-extrabold"} style={{ color: full ? "#047857" : partial ? "#b45309" : "#b91c1c" }}>
                  {e}/{q.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <SignatureBlock teacher={exam.info.teacher} />
    </div>
  );
}

export type GradesSort = "name" | "score";

/**
 * كشف درجات الطلاب لكل شعبة في صفحة (أو صفحات) مستقلة.
 * الشعبة التالية تبدأ دائماً في صفحة جديدة، وترويسة الجدول تتكرر عند امتداد الشعبة لأكثر من صفحة.
 */
export function PrintGrades({
  exam,
  scored,
  sections,
  stats,
  sort,
}: {
  exam: ExamFull;
  scored: Scored[];
  sections: string[];
  stats: Analysis["sections"];
  sort: GradesSort;
}) {
  const compact = exam.parts.length > 4;
  const partLabel = (ordinal: string, i: number) => (compact ? `س${i + 1}` : ordinal);

  return (
    <div className="text-[12px] text-slate-900">
      {sections.map((sec, si) => {
        const list = scored
          .filter((s) => s.section === sec)
          .sort((a, b) =>
            sort === "score"
              ? b.total - a.total || a.name.localeCompare(b.name, "ar")
              : a.name.localeCompare(b.name, "ar"),
          );
        const st = stats.find((x) => x.section === sec);

        return (
          <section key={sec}>
            {si > 0 && <div className="page-break" />}
            <PrintHeader title="كشف درجات الطلاب" subtitle={`${exam.info.examTitle} — شعبة ${sec}`} info={exam.info} />

            <table className="avoid-break mb-3 w-full">
              <tbody>
                <tr>
                  {[
                    ["الشعبة", sec],
                    ["عدد الطلاب", list.length],
                    ["المتوسط", st ? `${fmt(st.mean)} / ${exam.totalMarks}` : "—"],
                    ["أعلى درجة", st ? st.max : "—"],
                    ["أدنى درجة", st ? st.min : "—"],
                    ["نسبة النجاح", st ? `${fmt(st.passRate, 0)}٪` : "—"],
                  ].map(([l, v]) => (
                    <td key={String(l)} className="border border-slate-400 px-2 py-1.5 text-center align-top">
                      <div className="text-[10px] text-slate-500">{l}</div>
                      <div className="mt-0.5 text-sm font-extrabold">
                        <span className="ltr-num">{v}</span>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>

            <table className="w-full">
              <thead>
                <tr>
                  <th className={th} style={{ width: "5%" }}>
                    م
                  </th>
                  <th className={th} style={{ width: "33%" }}>
                    اسم الطالب
                  </th>
                  {exam.parts.map((p, i) => (
                    <th key={p.part} className={th} style={{ width: `${(34 / Math.max(1, exam.parts.length)).toFixed(2)}%` }}>
                      {partLabel(p.ordinal, i)} ({p.marks})
                    </th>
                  ))}
                  <th className={th} style={{ width: "11%" }}>
                    المجموع ({exam.totalMarks})
                  </th>
                  <th className={th} style={{ width: "7%" }}>
                    ٪
                  </th>
                  <th className={th} style={{ width: "10%" }}>
                    التقدير
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((s, i) => (
                  <tr key={s.id}>
                    <td className={td}>{i + 1}</td>
                    <td className={td + " text-start font-semibold"}>{s.name}</td>
                    {exam.parts.map((p) => (
                      <td key={p.part} className={td}>
                        {s.partEarned[p.part] ?? 0}
                      </td>
                    ))}
                    <td className={td + " font-extrabold"}>{s.total}</td>
                    <td className={td}>{fmt(s.percent, 0)}٪</td>
                    <td className={td}>{s.grade.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <SignatureBlock teacher={exam.info.teacher} />
          </section>
        );
      })}
    </div>
  );
}
