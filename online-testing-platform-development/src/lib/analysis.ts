import { isAnswered, scoreQuestion, topicColor, type AnswerValue, type ExamFull, type FullQuestion } from "./exam";

export type RawSubmission = {
  id: number;
  name: string;
  section: string;
  answers: Record<string, AnswerValue>;
  durationSeconds: number;
  createdAt: string;
};

export type GradeBand = {
  id: "excellent" | "vgood" | "good" | "pass" | "weak";
  label: string;
  min: number; // نسبة مئوية دنيا
  color: string;
  bg: string;
};

export const GRADE_BANDS: GradeBand[] = [
  { id: "excellent", label: "ممتاز", min: 90, color: "#047857", bg: "#d1fae5" },
  { id: "vgood", label: "جيد جداً", min: 80, color: "#0e7490", bg: "#cffafe" },
  { id: "good", label: "جيد", min: 70, color: "#1d4ed8", bg: "#dbeafe" },
  { id: "pass", label: "مقبول", min: 50, color: "#b45309", bg: "#fef3c7" },
  { id: "weak", label: "يحتاج دعماً", min: 0, color: "#b91c1c", bg: "#fee2e2" },
];

export function gradeOf(percent: number): GradeBand {
  return GRADE_BANDS.find((g) => percent >= g.min) ?? GRADE_BANDS[GRADE_BANDS.length - 1];
}

export type Scored = RawSubmission & {
  /** الدرجة المستحقة في كل سؤال (حسب رقم السؤال) */
  earned: Record<number, number>;
  /** مجموع الدرجات في كل قسم (حسب رقم القسم) */
  partEarned: Record<number, number>;
  total: number;
  max: number;
  percent: number;
  unanswered: number;
  grade: GradeBand;
};

export function scoreSubmission(sub: RawSubmission, exam: ExamFull): Scored {
  const earned: Record<number, number> = {};
  const partEarned: Record<number, number> = {};
  for (const p of exam.parts) partEarned[p.part] = 0;
  let unanswered = 0;
  let total = 0;
  for (const q of exam.questions) {
    const given = sub.answers[String(q.id)];
    if (!isAnswered(q, given)) unanswered++;
    const e = scoreQuestion(q, given);
    earned[q.id] = e;
    partEarned[q.part] = (partEarned[q.part] ?? 0) + e;
    total += e;
  }
  const max = exam.totalMarks;
  const percent = max > 0 ? (total / max) * 100 : 0;
  return { ...sub, earned, partEarned, total, max, percent, unanswered, grade: gradeOf(percent) };
}

export type QuestionStat = {
  q: FullQuestion;
  n: number;
  correct: number; // نالوا الدرجة الكاملة
  partial: number; // درجة جزئية (الفراغات)
  wrong: number;
  blank: number;
  pCorrect: number; // متوسط الدرجة كنسبة مئوية 0..100
  level: "easy" | "medium" | "hard";
  levelLabel: string;
  discrimination: number | null;
  discLabel: string;
  optionCounts: number[]; // للاختيار من متعدد وصح/خطأ
  topWrong: { index: number; count: number; percent: number } | null;
  blankCorrect: number[]; // لكل فراغ: عدد من أصابوا (أسئلة الفراغات)
};

export type TopicStat = { label: string; color: string; questions: number; percent: number };

export type SectionStat = {
  section: string;
  count: number;
  mean: number;
  max: number;
  min: number;
  passRate: number;
  parts: number[]; // متوسط كل قسم بنفس ترتيب exam.parts
};

export type Analysis = {
  n: number;
  totalMarks: number;
  passMarks: number;
  mean: number;
  median: number;
  max: number;
  min: number;
  std: number;
  passRate: number;
  excellentRate: number;
  avgDuration: number;
  alpha: number | null;
  reliabilityLabel: string;
  partMeans: { part: number; ordinal: string; mean: number; max: number }[];
  distribution: number[]; // عدد الطلاب لكل درجة من 0..الدرجة الكلية
  bands: { band: GradeBand; count: number; percent: number }[];
  questions: QuestionStat[];
  topics: TopicStat[];
  sections: SectionStat[];
  needSupport: Scored[];
  top: Scored[];
  recommendations: string[];
};

function levelOf(p: number): { level: QuestionStat["level"]; label: string } {
  if (p >= 80) return { level: "easy", label: "سهل" };
  if (p >= 50) return { level: "medium", label: "متوسط" };
  return { level: "hard", label: "صعب" };
}

function discLabel(d: number | null): string {
  if (d === null) return "—";
  if (d < 0) return "سالب — راجع السؤال";
  if (d >= 0.4) return "ممتاز";
  if (d >= 0.3) return "جيد";
  if (d >= 0.2) return "مقبول";
  return "ضعيف";
}

const NO_TOPIC = "غير مصنّف";

export function analyze(scored: Scored[], exam: ExamFull): Analysis {
  const n = scored.length;
  const totalMarks = exam.totalMarks;
  const passMarks = Math.ceil(totalMarks / 2);
  const totals = scored.map((s) => s.total).sort((a, b) => a - b);
  const sum = totals.reduce((a, b) => a + b, 0);
  const mean = n ? sum / n : 0;
  const median = n ? (n % 2 ? totals[(n - 1) / 2] : (totals[n / 2 - 1] + totals[n / 2]) / 2) : 0;
  const variance = n ? totals.reduce((a, t) => a + (t - mean) ** 2, 0) / n : 0;
  const std = Math.sqrt(variance);

  const passRate = n ? (scored.filter((s) => s.total >= passMarks).length / n) * 100 : 0;
  const excellentRate = n ? (scored.filter((s) => s.percent >= 90).length / n) * 100 : 0;
  const avgDuration = n ? scored.reduce((a, s) => a + s.durationSeconds, 0) / n : 0;

  const distribution = Array.from({ length: totalMarks + 1 }, () => 0);
  scored.forEach((s) => (distribution[Math.min(totalMarks, s.total)] += 1));

  const bands = GRADE_BANDS.map((band) => ({
    band,
    count: scored.filter((s) => s.grade.id === band.id).length,
    percent: 0,
  }));
  bands.forEach((b) => (b.percent = n ? (b.count / n) * 100 : 0));

  // ───── تحليل الأسئلة ─────
  const ranked = [...scored].sort((a, b) => b.total - a.total);
  const groupSize = Math.max(1, Math.round(n * 0.27));
  const canDiscriminate = n >= 6;
  const upper = canDiscriminate ? ranked.slice(0, groupSize) : [];
  const lower = canDiscriminate ? ranked.slice(-groupSize) : [];

  const questions: QuestionStat[] = exam.questions.map((q) => {
    const optionCount = q.kind === "tf" ? 2 : q.kind === "mcq" ? q.options.length : 0;
    const optionCounts = Array.from({ length: optionCount }, () => 0);
    const blankCorrect = Array.from({ length: q.kind === "blanks" ? q.blanks : 0 }, () => 0);
    let correct = 0;
    let partial = 0;
    let blank = 0;
    let earnedSum = 0;

    for (const s of scored) {
      const given = s.answers[String(q.id)];
      const e = s.earned[q.id] ?? 0;
      earnedSum += e;
      if (!isAnswered(q, given)) {
        // في الفراغات قد يكون الجواب جزئياً
        if (given === undefined || given === null) {
          blank++;
          continue;
        }
      }
      if (e === q.points) correct++;
      else if (e > 0) partial++;

      if (q.kind === "blanks") {
        if (Array.isArray(given) && Array.isArray(q.answer)) {
          q.answer.forEach((w, i) => {
            if (typeof given[i] === "string" && given[i] === w) blankCorrect[i] += 1;
          });
        }
      } else if (typeof given === "number" && optionCounts[given] !== undefined) {
        optionCounts[given] += 1;
      }
    }
    const wrong = n - correct - partial - blank;
    const pCorrect = n && q.points ? (earnedSum / (n * q.points)) * 100 : 0;
    const { level, label } = levelOf(pCorrect);

    let discrimination: number | null = null;
    if (canDiscriminate && q.points) {
      const ratio = (list: Scored[]) => list.reduce((a, s) => a + (s.earned[q.id] ?? 0) / q.points, 0) / list.length;
      discrimination = Math.round((ratio(upper) - ratio(lower)) * 100) / 100;
    }

    let topWrong: QuestionStat["topWrong"] = null;
    if (q.kind !== "blanks") {
      for (let index = 0; index < optionCounts.length; index++) {
        const count = optionCounts[index];
        if (index === q.answer || count === 0) continue;
        if (topWrong === null || count > topWrong.count) {
          topWrong = { index, count, percent: n ? (count / n) * 100 : 0 };
        }
      }
    }

    return {
      q,
      n,
      correct,
      partial,
      wrong,
      blank,
      pCorrect,
      level,
      levelLabel: label,
      discrimination,
      discLabel: discLabel(discrimination),
      optionCounts,
      topWrong,
      blankCorrect,
    };
  });

  // ───── المحاور ─────
  const topicLabels: string[] = [];
  for (const q of exam.questions) {
    const t = q.topic || NO_TOPIC;
    if (!topicLabels.includes(t)) topicLabels.push(t);
  }
  const topics: TopicStat[] = topicLabels.map((label, i) => {
    const stats = questions.filter((s) => (s.q.topic || NO_TOPIC) === label);
    const percent = stats.length ? stats.reduce((a, s) => a + s.pCorrect, 0) / stats.length : 0;
    return { label, color: topicColor(i), questions: stats.length, percent };
  });

  // ───── الشعب ─────
  // الشعب المعرّفة + أي شعبة قديمة وردت في النتائج
  const sectionNames = [...exam.info.sections];
  for (const s of scored) if (!sectionNames.includes(s.section)) sectionNames.push(s.section);
  const sections: SectionStat[] = sectionNames.map((section) => {
    const list = scored.filter((s) => s.section === section);
    const c = list.length;
    return {
      section,
      count: c,
      mean: c ? list.reduce((a, s) => a + s.total, 0) / c : 0,
      max: c ? Math.max(...list.map((s) => s.total)) : 0,
      min: c ? Math.min(...list.map((s) => s.total)) : 0,
      passRate: c ? (list.filter((s) => s.total >= passMarks).length / c) * 100 : 0,
      parts: exam.parts.map((p) => (c ? list.reduce((a, s) => a + (s.partEarned[p.part] ?? 0), 0) / c : 0)),
    };
  });

  // ───── الثبات (ألفا كرونباخ، وتساوي KR-20 للأسئلة ثنائية التصحيح) ─────
  let alpha: number | null = null;
  const k = exam.questions.length;
  if (n >= 5 && variance > 0 && k >= 2) {
    const sumVar = exam.questions.reduce((a, q) => {
      const vals = scored.map((s) => s.earned[q.id] ?? 0);
      const m = vals.reduce((x, y) => x + y, 0) / n;
      return a + vals.reduce((x, v) => x + (v - m) ** 2, 0) / n;
    }, 0);
    alpha = Math.round((k / (k - 1)) * (1 - sumVar / variance) * 100) / 100;
  }
  const reliabilityLabel =
    alpha === null ? "—" : alpha >= 0.8 ? "عالٍ" : alpha >= 0.6 ? "مقبول" : alpha >= 0.4 ? "متوسط" : "منخفض";

  const needSupport = ranked.filter((s) => s.total < passMarks).reverse();
  const top = ranked.filter((s) => s.percent >= 90);

  const partMeans = exam.parts.map((p) => ({
    part: p.part,
    ordinal: p.ordinal,
    mean: n ? scored.reduce((a, s) => a + (s.partEarned[p.part] ?? 0), 0) / n : 0,
    max: p.marks,
  }));

  const analysis: Analysis = {
    n,
    totalMarks,
    passMarks,
    mean,
    median,
    max: n ? totals[n - 1] : 0,
    min: n ? totals[0] : 0,
    std,
    passRate,
    excellentRate,
    avgDuration,
    alpha,
    reliabilityLabel,
    partMeans,
    distribution,
    bands,
    questions,
    topics,
    sections,
    needSupport,
    top,
    recommendations: [],
  };
  analysis.recommendations = buildRecommendations(analysis);
  return analysis;
}

/** رمز السؤال معزول اتجاهياً حتى لا تختلط الأرقام مع علامات الترقيم العربية. */
function ql(label: string): string {
  return `س\u2066${label}\u2069`;
}

function buildRecommendations(a: Analysis): string[] {
  const out: string[] = [];
  if (a.n === 0) return out;

  const meanPct = a.totalMarks ? (a.mean / a.totalMarks) * 100 : 0;
  if (meanPct >= 85)
    out.push(`مستوى الصف مرتفع؛ متوسط الدرجات ${a.mean.toFixed(1)} من ${a.totalMarks} (${meanPct.toFixed(0)}٪). يُوصى بتقديم أنشطة إثرائية للمتفوقين.`);
  else if (meanPct >= 65)
    out.push(`مستوى الصف جيد؛ متوسط الدرجات ${a.mean.toFixed(1)} من ${a.totalMarks} (${meanPct.toFixed(0)}٪) مع وجود فرصة للتحسين في بعض المحاور.`);
  else
    out.push(`مستوى الصف دون المأمول؛ متوسط الدرجات ${a.mean.toFixed(1)} من ${a.totalMarks} (${meanPct.toFixed(0)}٪). يُوصى بمراجعة شاملة للدروس قبل الانتقال لوحدة جديدة.`);

  const weakTopics = [...a.topics].filter((t) => t.percent < 70).sort((x, y) => x.percent - y.percent);
  if (weakTopics.length) {
    out.push(
      `المحاور الأضعف أداءً: ${weakTopics
        .slice(0, 3)
        .map((t) => `${t.label} (${t.percent.toFixed(0)}٪)`)
        .join("، ")} — يُنصح بإعادة شرحها بأمثلة وأنشطة تطبيقية.`,
    );
  } else {
    out.push("جميع المحاور حققت نسبة إتقان 70٪ فأكثر.");
  }

  const hard = a.questions.filter((s) => s.level === "hard");
  if (hard.length) {
    out.push(`أسئلة صعبة (أقل من 50٪ إجابات صحيحة): ${hard.map((s) => ql(s.q.label)).join("، ")} — راجع صياغتها وتأكد من وضوح المفهوم لدى الطلاب.`);
  }

  const distractors = a.questions.filter((s) => s.q.kind === "mcq" && s.topWrong && s.topWrong.percent >= 30 && s.level !== "easy");
  if (distractors.length) {
    out.push(`هناك مشتتات جذبت أكثر من 30٪ من الطلاب في الأسئلة: ${distractors.map((s) => ql(s.q.label)).join("، ")} — تدل على وجود مفهوم خاطئ شائع يستحق التصحيح.`);
  }

  const negative = a.questions.filter((s) => s.discrimination !== null && s.discrimination < 0);
  if (negative.length) {
    out.push(`أسئلة بتمييز سالب (${negative.map((s) => ql(s.q.label)).join("، ")}): الطلاب المتفوقون أخطؤوا فيها أكثر من الضعاف، فيُستحسن التأكد من صحة الإجابة النموذجية.`);
  }

  const easy = a.questions.filter((s) => s.pCorrect >= 95);
  if (a.questions.length >= 6 && easy.length >= Math.ceil(a.questions.length * 0.3)) {
    out.push(`${easy.length} أسئلة أجاب عنها 95٪ فأكثر بشكل صحيح؛ قد تكون سهلة جداً ولا تميّز بين مستويات الطلاب.`);
  }

  if (a.needSupport.length) {
    out.push(`يوجد ${a.needSupport.length} طالباً/طالبة دون الدرجة ${a.passMarks} ويحتاجون إلى خطة علاجية وتدريب إضافي.`);
  }
  if (a.top.length) {
    out.push(`يوجد ${a.top.length} طالباً/طالبة حققوا 90٪ فأكثر؛ يمكن تكريمهم وإشراكهم في دعم زملائهم.`);
  }

  const secs = a.sections.filter((s) => s.count > 0);
  if (secs.length === 2) {
    const diff = Math.abs(secs[0].mean - secs[1].mean);
    if (diff >= Math.max(1.5, a.totalMarks * 0.075)) {
      const hi = secs[0].mean > secs[1].mean ? secs[0] : secs[1];
      const lo = hi === secs[0] ? secs[1] : secs[0];
      out.push(`تفوّقت شعبة (${hi.section}) على شعبة (${lo.section}) بفارق ${diff.toFixed(1)} درجة في المتوسط؛ يُنصح بتحليل أسباب الفرق ومشاركة الممارسات الناجحة.`);
    }
  }

  return out;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 1) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m === 0) return `${s} ث`;
  return `${m} د ${s.toString().padStart(2, "0")} ث`;
}
