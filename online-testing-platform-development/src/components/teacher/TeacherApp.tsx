"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookIcon } from "@/components/SchoolHeader";
import { analyze, formatDuration, scoreSubmission, type RawSubmission, type Scored } from "@/lib/analysis";
import { DEFAULT_INFO, DEFAULT_SETTINGS, type ExamFull, type ExamSummary } from "@/lib/exam";
import ExamSwitcher from "./ExamSwitcher";
import EditStudentModal from "./EditStudentModal";
import InfoTab from "./InfoTab";
import OverviewTab from "./OverviewTab";
import GradesModal from "./GradesModal";
import { PrintGrades, PrintReport, PrintStudent, type GradesSort } from "./PrintViews";
import QuestionManager from "./QuestionManager";
import QuestionsTab from "./QuestionsTab";
import ResultsTab from "./ResultsTab";
import StudentModal from "./StudentModal";
import { fmtDate } from "./ui";

type Status = "loading" | "login" | "ready" | "error";
type Tab = "overview" | "results" | "questions" | "manage" | "info";
type Filter = string; // "all" أو اسم شعبة
type PrintMode = { kind: "report" } | { kind: "student"; id: number } | { kind: "grades"; section: string | null };

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "نظرة عامة" },
  { id: "results", label: "نتائج الطلاب" },
  { id: "questions", label: "تحليل الأسئلة" },
  { id: "manage", label: "إدارة الأسئلة" },
  { id: "info", label: "بيانات الاختبار" },
];

export default function TeacherApp() {
  const [status, setStatus] = useState<Status>("loading");
  const [subs, setSubs] = useState<RawSubmission[]>([]);
  const [exam, setExam] = useState<ExamFull>({
    id: 0,
    slug: "",
    isActive: true,
    parts: [],
    questions: [],
    totalMarks: 0,
    settings: DEFAULT_SETTINGS,
    info: DEFAULT_INFO,
  });
  const [tab, setTab] = useState<Tab>("overview");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Scored | null>(null);
  const [editing, setEditing] = useState<Scored | null>(null);
  const [gradesOpen, setGradesOpen] = useState(false);
  const [gradesSort, setGradesSort] = useState<GradesSort>("name");
  const [printMode, setPrintMode] = useState<PrintMode>({ kind: "report" });
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState("");
  const [lastLoad, setLastLoad] = useState<string>("");
  const [errorDetail, setErrorDetail] = useState("");
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const examIdRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await fetch(`/api/teacher/results${examIdRef.current ? `?exam=${examIdRef.current}` : ""}`, { cache: "no-store" });
      if (res.status === 401) {
        setStatus("login");
        return;
      }
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { detail?: string; error?: string };
        throw new Error(j.detail ?? j.error ?? "failed");
      }
      const data = (await res.json()) as { submissions: RawSubmission[]; exam: ExamFull; exams: ExamSummary[] };
      setSubs(data.submissions);
      setExam(data.exam);
      setExams(data.exams);
      examIdRef.current = data.exam.id;
      try {
        localStorage.setItem("teacher-exam-id", String(data.exam.id));
      } catch {
        /* ignore */
      }
      setLastLoad(new Date().toISOString());
      setStatus("ready");
    } catch (e) {
      setErrorDetail(e instanceof Error ? e.message : "");
      if (!silent) setStatus((s) => (s === "ready" ? s : "error"));
      else showToast("تعذّر تحديث البيانات");
    } finally {
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("teacher-exam-id"));
      if (Number.isInteger(saved) && saved > 0) examIdRef.current = saved;
    } catch {
      /* ignore */
    }
    void load();
  }, [load]);

  function switchExam(id: number) {
    if (id === examIdRef.current) return;
    examIdRef.current = id;
    setFilter("all");
    setSelected(null);
    void load();
  }

  // تحديث تلقائي كل 30 ثانية
  useEffect(() => {
    if (status !== "ready") return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 30000);
    return () => clearInterval(t);
  }, [status, load]);

  // الشعب المعرّفة + أي شعبة قديمة وردت في النتائج
  const sectionList = useMemo(() => {
    const list = [...exam.info.sections];
    for (const s of subs) if (!list.includes(s.section)) list.push(s.section);
    return list;
  }, [exam.info.sections, subs]);

  const scoredAll = useMemo(() => subs.map((s) => scoreSubmission(s, exam)), [subs, exam]);
  const scored = useMemo(() => (filter === "all" ? scoredAll : scoredAll.filter((s) => s.section === filter)), [scoredAll, filter]);
  const analysis = useMemo(() => analyze(scored, exam), [scored, exam]);
  const analysisAll = useMemo(() => analyze(scoredAll, exam), [scoredAll, exam]);

  const filterLabel = filter === "all" ? "جميع الشعب" : `شعبة ${filter}`;
  // الشعب التي ستُطبع في كشف الدرجات: شعبة محددة، أو كل الشعب التي فيها نتائج (كل شعبة في صفحة مستقلة)
  const gradesSections = useMemo(
    () =>
      sectionList.map((name) => {
        const st = analysisAll.sections.find((x) => x.section === name);
        return { name, count: st?.count ?? 0, mean: st?.mean ?? 0 };
      }),
    [sectionList, analysisAll],
  );
  const printGradesList =
    printMode.kind === "grades"
      ? printMode.section
        ? [printMode.section]
        : gradesSections.filter((s) => s.count > 0).map((s) => s.name)
      : [];

  const printStudent = printMode.kind === "student" ? scoredAll.find((s) => s.id === printMode.id) : undefined;

  function doPrint(mode: PrintMode, fileTitle: string) {
    setPrintMode(mode);
    const prev = document.title;
    setTimeout(() => {
      document.title = fileTitle;
      const restore = () => {
        document.title = prev;
        window.removeEventListener("afterprint", restore);
      };
      window.addEventListener("afterprint", restore);
      window.print();
      setTimeout(restore, 4000);
    }, 300);
  }

  async function logout() {
    await fetch("/api/teacher/logout", { method: "POST" }).catch(() => {});
    setSubs([]);
    setStatus("login");
  }

  async function removeOne(s: Scored) {
    if (!window.confirm(`حذف نتيجة الطالب «${s.name}» نهائياً؟`)) return;
    const res = await fetch(`/api/teacher/results?id=${s.id}`, { method: "DELETE" });
    if (res.ok) {
      setSelected(null);
      showToast("تم حذف النتيجة");
      void load(true);
    } else showToast("تعذّر الحذف");
  }

  async function removeAll() {
    if (subs.length === 0) return;
    if (!window.confirm(`سيتم حذف جميع النتائج (${subs.length}) نهائياً. هل أنت متأكد؟`)) return;
    if (!window.confirm("تأكيد أخير: لا يمكن التراجع عن حذف جميع النتائج.")) return;
    const res = await fetch(`/api/teacher/results?all=1&exam=${exam.id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("تم حذف جميع النتائج");
      void load(true);
    } else showToast("تعذّر الحذف");
  }

  function exportCsv() {
    const header = [
      "الاسم",
      "الشعبة",
      ...exam.parts.map((p) => `السؤال ${p.ordinal} (${p.marks})`),
      `المجموع (${exam.totalMarks})`,
      "النسبة %",
      "التقدير",
      "زمن الحل",
      "وقت التسليم",
      ...exam.questions.map((q) => `س${q.label}`),
    ];
    const rows = scored.map((s) => [
      s.name,
      s.section,
      ...exam.parts.map((p) => s.partEarned[p.part] ?? 0),
      s.total,
      Math.round(s.percent),
      s.grade.label,
      formatDuration(s.durationSeconds),
      fmtDate(s.createdAt),
      ...exam.questions.map((q) => s.earned[q.id] ?? 0),
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `نتائج-${exam.info.subject}-${filter === "all" ? "كل-الشعب" : "شعبة-" + filter}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyLink() {
    const url = `${window.location.origin}/e/${exam.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("تم نسخ رابط الاختبار للطلاب ✓");
    } catch {
      window.prompt("انسخ رابط الاختبار:", url);
    }
  }

  // ───────────────────────── شاشات الحالة ─────────────────────────
  if (status === "loading") {
    return (
      <main className="grid min-h-dvh place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-200 border-t-teal-700" />
      </main>
    );
  }

  if (status === "login") {
    return <LoginScreen onSuccess={() => void load()} />;
  }

  if (status === "error") {
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="max-w-sm rounded-3xl bg-white p-8 text-center shadow-xl">
          <p className="text-lg font-extrabold text-slate-900">تعذّر تحميل البيانات</p>
          <p className="mt-2 text-sm text-slate-500">تحقق من الاتصال بالإنترنت وبقاعدة البيانات ثم أعد المحاولة.</p>
          {errorDetail && (
            <p dir="ltr" className="mt-3 break-words rounded-lg bg-slate-100 p-2 text-start text-[11px] leading-5 text-slate-500">
              {errorDetail}
            </p>
          )}
          <button onClick={() => void load()} className="mt-5 rounded-xl bg-teal-700 px-6 py-2.5 font-bold text-white hover:bg-teal-800">
            إعادة المحاولة
          </button>
        </div>
      </main>
    );
  }

  // ───────────────────────── لوحة المعلم ─────────────────────────
  return (
    <>
      <div className="no-print min-h-dvh pb-16">
        <header className="border-b border-teal-900/10 bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <BookIcon className="h-11 w-11" />
              <div>
                <h1 className="text-lg font-extrabold leading-tight text-slate-900">لوحة المعلم</h1>
                <p className="text-xs text-slate-500">
                  {exam.info.examTitle} • {exam.info.school}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={copyLink} className="rounded-xl border-2 border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                نسخ رابط الطلاب
              </button>
              <button onClick={() => void load()} disabled={refreshing} className="rounded-xl border-2 border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                {refreshing ? "..." : "تحديث"}
              </button>
              <button onClick={exportCsv} disabled={scored.length === 0} className="rounded-xl border-2 border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                تصدير Excel
              </button>
              <button
                onClick={() => setGradesOpen(true)}
                className="rounded-xl border-2 border-teal-700 px-3 py-2 text-xs font-extrabold text-teal-800 hover:bg-teal-50"
              >
                كشف الدرجات PDF
              </button>
              <button
                onClick={() => doPrint({ kind: "report" }, `تقرير-تحليل-الاختبار-${filterLabel}`)}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-teal-700/25 hover:bg-teal-800"
              >
                طباعة التقرير / PDF
              </button>
              <button onClick={logout} className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200">
                خروج
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-4 px-4 pt-4">
          <ExamSwitcher
            exams={exams}
            exam={exam}
            onSwitch={switchExam}
            onChanged={() => void load(true)}
            onCreated={(id) => {
              examIdRef.current = id;
              setFilter("all");
              setTab("manage");
              void load();
            }}
            notify={showToast}
          />

          {/* الفلتر */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
              {(["all", ...sectionList] as Filter[]).map((f) => {
                const count = f === "all" ? scoredAll.length : scoredAll.filter((s) => s.section === f).length;
                const active = filter === f;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`rounded-xl px-4 py-2 text-sm font-extrabold transition ${active ? "bg-teal-700 text-white shadow" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    {f === "all" ? "الكل" : `شعبة ${f}`} <span className={`text-xs ${active ? "text-teal-100" : "text-slate-400"}`}>({count})</span>
                  </button>
                );
              })}
            </div>
            {lastLoad && <span className="text-xs text-slate-400">آخر تحديث: <span className="ltr-num">{fmtDate(lastLoad)}</span> • تحديث تلقائي كل 30 ثانية</span>}
          </div>

          {/* التبويبات */}
          <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${
                  tab === t.id ? "bg-teal-800 text-white shadow-md" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
            {tab === "results" && subs.length > 0 && (
              <button onClick={removeAll} className="ms-auto shrink-0 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-rose-700 hover:bg-rose-100">
                حذف جميع النتائج
              </button>
            )}
          </nav>

          <div className="fade-up">
            {tab === "overview" && <OverviewTab a={analysis} all={analysisAll} />}
            {tab === "results" && (
              <ResultsTab
                scored={scored}
                parts={exam.parts}
                totalMarks={exam.totalMarks}
                onView={setSelected}
                onGrades={() => setGradesOpen(true)}
                onEdit={setEditing}
                onPrint={(s) => doPrint({ kind: "student", id: s.id }, `نتيجة-${s.name}`)}
                onDelete={removeOne}
              />
            )}
            {tab === "questions" && <QuestionsTab a={analysis} exam={exam} />}
            {tab === "info" && (
              <InfoTab
                key={exam.id}
                exam={exam}
                onSaved={() => void load(true)}
                onDeleted={() => {
                  examIdRef.current = null;
                  void load();
                }}
                notify={showToast}
              />
            )}
            {tab === "manage" && (
              <QuestionManager exam={exam} submissionsCount={subs.length} onChanged={() => void load(true)} notify={showToast} />
            )}
          </div>
        </main>

        {selected && (
          <StudentModal
            s={scoredAll.find((x) => x.id === selected.id) ?? selected}
            exam={exam}
            onClose={() => setSelected(null)}
            onPrint={() => doPrint({ kind: "student", id: selected.id }, `نتيجة-${selected.name}`)}
            onEdit={() => setEditing(scoredAll.find((x) => x.id === selected.id) ?? selected)}
          />
        )}

        {gradesOpen && (
          <GradesModal
            sections={gradesSections}
            totalMarks={exam.totalMarks}
            sort={gradesSort}
            onSort={setGradesSort}
            onClose={() => setGradesOpen(false)}
            onPrint={(section) => {
              setGradesOpen(false);
              doPrint({ kind: "grades", section }, `كشف-درجات-${exam.info.subject}-${section ? `شعبة-${section}` : "كل-الشعب"}`);
            }}
          />
        )}

        {editing && (
          <EditStudentModal
            key={editing.id}
            student={editing}
            sections={exam.info.sections}
            onClose={() => setEditing(null)}
            onSaved={(name) => {
              setEditing(null);
              showToast(`تم تعديل بيانات «${name}» ✓`);
              void load(true);
            }}
          />
        )}

        {toast && (
          <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white shadow-xl">{toast}</div>
        )}
      </div>

      {/* نسخة الطباعة (تظهر فقط عند الطباعة / حفظ PDF) */}
      <div className="print-only">
        {printMode.kind === "grades" ? (
          <PrintGrades exam={exam} scored={scoredAll} sections={printGradesList} stats={analysisAll.sections} sort={gradesSort} />
        ) : printMode.kind === "student" && printStudent ? (
          <PrintStudent s={printStudent} exam={exam} />
        ) : (
          <PrintReport a={analysis} all={analysisAll} scored={scored} exam={exam} filterLabel={filterLabel} />
        )}
      </div>
    </>
  );
}

function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/teacher/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        onSuccess();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "تعذّر تسجيل الدخول");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <form onSubmit={submit} className="fade-up w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-xl shadow-teal-900/10 ring-1 ring-teal-900/10">
        <div className="bg-gradient-to-l from-teal-800 to-teal-600 px-6 py-7 text-center text-white">
          <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-white/90">
            <BookIcon className="h-11 w-11" />
          </div>
          <h1 className="text-xl font-extrabold">لوحة المعلم</h1>
        </div>
        <div className="space-y-4 p-6">
          <div>
            <label htmlFor="pw" className="mb-1.5 block text-sm font-bold text-slate-700">
              الرقم السري
            </label>
            <input
              id="pw"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              dir="ltr"
              className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-center text-sm font-bold text-rose-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || !password.trim()}
            className="w-full rounded-2xl bg-teal-700 px-6 py-3.5 text-lg font-extrabold text-white shadow-lg shadow-teal-700/30 transition hover:bg-teal-800 disabled:opacity-50"
          >
            {busy ? "جارٍ التحقق..." : "دخول"}
          </button>
          <Link href="/" className="block text-center text-sm font-semibold text-slate-500 hover:text-teal-800">
            العودة لصفحة الاختبار
          </Link>
        </div>
      </form>
    </main>
  );
}
