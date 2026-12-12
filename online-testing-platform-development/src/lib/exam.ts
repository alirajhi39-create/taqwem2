/**
 * أنواع وبيانات الاختبار المشتركة بين الخادم والمتصفح.
 * ملاحظة: نسخة الطالب (Question) لا تحتوي على الإجابات الصحيحة، أما FullQuestion فللمعلم فقط.
 */

export const SCHOOL = {
  country: "المملكة العربية السعودية",
  ministry: "وزارة التعليم",
  name: "مدرسة العروس الابتدائية",
  subject: "دراسات إسلامية",
  grade: "الثالث",
  year: "١٤٤٨هـ",
  teacher: "علي عبدالله راجحي",
  examTitle: "اختبار دراسات إسلامية ثالث",
} as const;

export const SECTIONS = ["أ", "ب"] as const;
export type SectionName = (typeof SECTIONS)[number];

export const OPTION_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و"] as const;
export const TF_LABELS = ["خطأ", "صح"] as const; // 0 = خطأ ، 1 = صح

export const MAX_OPTIONS = 6;
export const MIN_OPTIONS = 2;
export const MAX_BLANKS = 8;

const ORDINALS = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
export function ordinal(n: number): string {
  return ORDINALS[n - 1] ?? `رقم ${n}`;
}

export function marksText(n: number): string {
  if (n === 1) return "درجة واحدة";
  if (n === 2) return "درجتان";
  if (n <= 10) return `${n} درجات`;
  return `${n} درجة`;
}

export type QuestionKind = "mcq" | "tf" | "blanks";

export const KIND_LABELS: Record<QuestionKind, string> = {
  mcq: "اختيار من متعدد",
  tf: "صح / خطأ",
  blanks: "فراغات (سحب وإفلات)",
};

export type Question = {
  id: number;
  part: number; // رقم القسم (مفتاح داخلي)
  partIndex: number; // ترتيب القسم (1 = الأول)
  no: number; // رقم السؤال داخل القسم
  label: string; // مثل 1-3
  kind: QuestionKind;
  /** نص السؤال. في أسئلة الفراغات تظهر الفراغات على شكل ____ */
  text: string;
  /** خيارات الاختيار من متعدد، أو "بنك الكلمات" في أسئلة الفراغات */
  options: string[];
  topic: string;
  points: number;
  /** عدد الفراغات (لأسئلة الفراغات فقط) */
  blanks: number;
};

/** mcq: رقم الخيار ، tf: 1=صح 0=خطأ ، blanks: الكلمة الصحيحة لكل فراغ */
export type FullQuestion = Question & { answer: number | string[] };

export type Part = { part: number; ordinal: string; title: string; marks: number };

export type ExamSettings = {
  /** خلط ترتيب الخيارات (وبنك الكلمات) لكل طالب */
  shuffleAnswers: boolean;
  /** إظهار درجة الطالب بعد إرسال الاختبار */
  showScore: boolean;
};

export const DEFAULT_SETTINGS: ExamSettings = { shuffleAnswers: true, showScore: true };

export type ExamPublic = { parts: Part[]; questions: Question[]; totalMarks: number; settings: ExamSettings };
export type ExamFull = { parts: Part[]; questions: FullQuestion[]; totalMarks: number; settings: ExamSettings };

/** نتيجة الطالب التي تُعرض له بعد الإرسال */
export type StudentResult = {
  score: number;
  total: number;
  percent: number;
  parts: { ordinal: string; earned: number; max: number }[];
};

/** ترتيب عشوائي ثابت لقيمة seed معينة (حتى لا يتغير الترتيب عند تحديث الصفحة). */
export function seededOrder(n: number, seed: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = (seed >>> 0) || 1;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

export function mixSeed(seed: number, id: number): number {
  return (Math.imul(seed ^ 0x9e3779b9, 2654435761) + Math.imul(id + 1, 40503)) >>> 0;
}

export type AnswerValue = number | (string | null)[];
export type Answers = Record<string, AnswerValue>;

export const BLANK_SPLIT = /_{3,}/;

export function blankCount(text: string): number {
  return text.split(BLANK_SPLIT).length - 1;
}

export function normWord(w: string): string {
  return w.replace(/\s+/g, " ").trim();
}

/** هل أجاب الطالب عن السؤال كاملاً؟ (في الفراغات يجب ملء كل الفراغات) */
export function isAnswered(q: Question, v: AnswerValue | undefined | null): boolean {
  if (v === undefined || v === null) return false;
  if (q.kind === "blanks") {
    return Array.isArray(v) && v.length === q.blanks && v.every((w) => typeof w === "string" && w.length > 0);
  }
  return typeof v === "number";
}

/** الدرجة المستحقة في سؤال (الفراغات: درجة لكل فراغ صحيح). */
export function scoreQuestion(q: FullQuestion, v: AnswerValue | undefined | null): number {
  if (v === undefined || v === null) return 0;
  if (q.kind === "blanks") {
    if (!Array.isArray(v) || !Array.isArray(q.answer)) return 0;
    let c = 0;
    q.answer.forEach((w, i) => {
      const given = v[i];
      if (typeof given === "string" && normWord(given) === normWord(w)) c++;
    });
    return c;
  }
  return typeof v === "number" && v === q.answer ? q.points : 0;
}

/** يملأ الفراغات بالكلمات المعطاة لعرض الجملة كاملة. */
export function fillBlanks(text: string, words: (string | null)[]): string {
  const parts = text.split(BLANK_SPLIT);
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const w = words[i - 1];
    out += (w ? `«${w}»` : "____") + parts[i];
  }
  return out;
}

/** نص مختصر يصف إجابة الطالب. */
export function answerLabel(q: Question, value: AnswerValue | undefined | null): string {
  if (value === undefined || value === null) return "لم يجب";
  if (q.kind === "tf") return typeof value === "number" ? (TF_LABELS[value] ?? "—") : "—";
  if (q.kind === "blanks") return Array.isArray(value) ? fillBlanks(q.text, value) : "—";
  if (typeof value !== "number") return "—";
  const letter = OPTION_LETTERS[value];
  const text = q.options[value];
  return letter && text ? `${letter}) ${text}` : "—";
}

/** نص مختصر يصف الإجابة الصحيحة. */
export function correctLabel(q: FullQuestion): string {
  return answerLabel(q, q.answer);
}

const PALETTE = ["#0f766e", "#2563eb", "#b45309", "#7c3aed", "#be123c", "#0e7490", "#4d7c0f", "#c2410c", "#a21caf", "#475569"];
export function topicColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}

export function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}
