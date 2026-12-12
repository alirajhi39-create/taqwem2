import { MAX_BLANKS, MAX_OPTIONS, MIN_OPTIONS, normWord, type QuestionKind } from "./exam";

/** ما يرسله محرر الأسئلة في لوحة المعلم. */
export type QuestionInput = {
  /** رقم قسم موجود، أو "new" لإنشاء قسم جديد */
  part: number | "new";
  partTitle?: string;
  kind: QuestionKind;
  /** في الفراغات: جملة تحتوي الكلمات الصحيحة بين [[ ]] مثل: من شروط الصلاة [[الطهارة]] */
  text: string;
  options?: string[];
  correct?: number;
  distractors?: string[];
  topic?: string;
  points?: number;
};

export type ParsedQuestion = {
  kind: QuestionKind;
  text: string;
  options: string[];
  answer: number | string[];
  topic: string;
  points: number;
};

export const BLANK_SOURCE_RE = /\[\[([^\[\]]+?)\]\]/g;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** يحوّل مدخلات المحرر إلى الشكل المخزَّن، مع التحقق من الصحة. */
export function parseQuestionInput(
  raw: unknown,
): { ok: true; value: ParsedQuestion } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "بيانات غير صالحة" };
  const b = raw as Record<string, unknown>;

  const kind = b.kind;
  if (kind !== "mcq" && kind !== "tf" && kind !== "blanks") return { ok: false, error: "نوع السؤال غير صالح" };

  const text = typeof b.text === "string" ? b.text.trim() : "";
  if (text.length < 3) return { ok: false, error: "اكتب نص السؤال" };
  if (text.length > 600) return { ok: false, error: "نص السؤال طويل جداً (الحد 600 حرف)" };

  const topic = typeof b.topic === "string" ? b.topic.replace(/\s+/g, " ").trim().slice(0, 60) : "";

  if (kind === "tf") {
    const correct = b.correct;
    if (correct !== 0 && correct !== 1) return { ok: false, error: "حدد هل العبارة صحيحة أم خاطئة" };
    const points = clampPoints(b.points);
    return { ok: true, value: { kind, text, options: [], answer: correct, topic, points } };
  }

  if (kind === "mcq") {
    const optsRaw = Array.isArray(b.options) ? b.options : [];
    const options = optsRaw.map((o) => (typeof o === "string" ? normWord(o) : ""));
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
      return { ok: false, error: `عدد الخيارات يجب أن يكون بين ${MIN_OPTIONS} و${MAX_OPTIONS}` };
    }
    if (options.some((o) => o.length === 0)) return { ok: false, error: "لا يمكن ترك خيار فارغاً" };
    if (options.some((o) => o.length > 200)) return { ok: false, error: "أحد الخيارات طويل جداً" };
    if (new Set(options).size !== options.length) return { ok: false, error: "يوجد خياران متطابقان" };
    const correct = b.correct;
    if (typeof correct !== "number" || !Number.isInteger(correct) || correct < 0 || correct >= options.length) {
      return { ok: false, error: "حدد الإجابة الصحيحة" };
    }
    return { ok: true, value: { kind, text, options, answer: correct, topic, points: clampPoints(b.points) } };
  }

  // ───── فراغات ─────
  const words: string[] = [];
  for (const m of text.matchAll(BLANK_SOURCE_RE)) words.push(normWord(m[1]));
  if (words.length === 0) {
    return { ok: false, error: "ضع الكلمة الصحيحة لكل فراغ بين قوسين مزدوجين، مثل: [[الطهارة]]" };
  }
  if (words.length > MAX_BLANKS) return { ok: false, error: `الحد الأقصى ${MAX_BLANKS} فراغات في السؤال الواحد` };
  if (words.some((w) => w.length === 0 || w.length > 60)) return { ok: false, error: "الكلمة داخل [[ ]] فارغة أو طويلة جداً" };

  const stored = text.replace(BLANK_SOURCE_RE, "____");
  if (/_{3,}/.test(stored.replace(/____/g, "")) || (stored.match(/_{3,}/g) ?? []).length !== words.length) {
    return { ok: false, error: "لا تكتب شرطات سفلية يدوياً؛ ضع الكلمة الصحيحة بين [[ ]] وسيُنشئ النظام الفراغ تلقائياً" };
  }

  const dRaw = Array.isArray(b.distractors) ? b.distractors : [];
  const distractors = dRaw
    .map((d) => (typeof d === "string" ? normWord(d) : ""))
    .filter((d) => d.length > 0);
  if (distractors.some((d) => d.length > 60)) return { ok: false, error: "إحدى الكلمات المشتتة طويلة جداً" };
  if (distractors.length > 8) return { ok: false, error: "الحد الأقصى 8 كلمات مشتتة" };

  const bank = shuffle([...words, ...distractors]);
  return {
    ok: true,
    value: { kind, text: stored, options: bank, answer: words, topic, points: words.length },
  };
}

function clampPoints(v: unknown): number {
  const n = typeof v === "number" ? Math.round(v) : 1;
  return Math.max(1, Math.min(10, Number.isFinite(n) ? n : 1));
}
