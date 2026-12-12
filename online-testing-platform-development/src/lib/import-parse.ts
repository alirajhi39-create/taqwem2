import type { QuestionKind } from "./exam";

/**
 * محللات استيراد الأسئلة (دوال نقية بلا مكتبات): تحوّل نصاً أو صفوف جدول إلى أسئلة مقترحة.
 * التحليل تقريبي بطبيعته، لذلك يراجع المعلم النتيجة ويعدّلها في نافذة المعاينة قبل الحفظ.
 */

export type ImportedQuestion = {
  /** عنوان القسم الذي ورد فيه السؤال في الملف (إن وُجد) */
  partTitle: string | null;
  kind: QuestionKind;
  /** نص السؤال (في الفراغات: الجملة مع الكلمات الصحيحة بين [[ ]]) */
  text: string;
  options: string[];
  /** رقم الخيار الصحيح (اختيار من متعدد) أو 1=صح 0=خطأ (صح/خطأ) أو null إن لم يُعرف */
  correct: number | null;
  distractors: string[];
  topic: string;
  points: number;
};

export type ImportResult = { questions: ImportedQuestion[]; warnings: string[] };

// ───────────────────────── أدوات ─────────────────────────

export function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

/** تنظيف النص المستخرج: توحيد الحروف، حذف علامات الاتجاه المخفية، توحيد المسافات. */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .normalize("NFKC")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[ \t\u00a0\u2002\u2003\u2009]+/g, " ");
}

const OPTION_LETTERS: string[][] = [
  ["أ", "ا", "a", "A"],
  ["ب", "b", "B"],
  ["ج", "c", "C"],
  ["د", "d", "D"],
  ["هـ", "ه", "e", "E"],
];

function letterIndex(s: string): number {
  const t = s.trim();
  for (let i = 0; i < OPTION_LETTERS.length; i++) if (OPTION_LETTERS[i].includes(t)) return i;
  return -1;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Marker = { letter: number; start: number; end: number };

/** يبحث عن علامات الخيارات (أ) ب) ج. ...) بالتسلسل المطلوب. */
function findMarkers(s: string, order: number[]): Marker[] {
  const out: Marker[] = [];
  let pos = 0;
  for (const li of order) {
    const alt = OPTION_LETTERS[li].map(esc).join("|");
    const re = new RegExp(`(?:^|[\\s(\\[])[(\\[]?\\s*(?:${alt})\\s*[)\\]]|(?:^|\\s)(?:${alt})\\s*[.\\-–ـ:](?=\\s)`, "g");
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m) break;
    out.push({ letter: li, start: m.index, end: m.index + m[0].length });
    pos = m.index + m[0].length;
  }
  return out;
}

function parseHint(hintRaw: string): { index: number | null; tf: 0 | 1 | null } {
  const h = hintRaw.replace(/[()\[\].:\-–ـ،,]/g, " ").trim();
  if (/^(?:صح|صحيح|صحيحة|true|نعم)(?:\s|$)/i.test(h)) return { index: null, tf: 1 };
  if (/^(?:خطأ|خطا|خاطئ|خاطئة|خاطيء|false|لا)(?:\s|$)/i.test(h)) return { index: null, tf: 0 };
  const first = h.split(/\s+/)[0] ?? "";
  const li = letterIndex(first);
  if (li >= 0) return { index: li, tf: null };
  const n = Number(toLatinDigits(first));
  if (Number.isInteger(n) && n >= 1 && n <= 6) return { index: n - 1, tf: null };
  return { index: null, tf: null };
}

const BLANK_SRC = /\[\[[^\[\]]+\]\]/;

function splitList(s: string): string[] {
  return s
    .split(/[،,;؛|\n]/)
    .map((x) => x.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// ───────────────────────── النص (Word / PDF) ─────────────────────────

const ORD = ["الأول", "الاول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
const PART_RE = new RegExp(`^(?:السؤال|سؤال)\\s*(${ORD.join("|")}|\\d+)\\s*[:：\\-–ـ.]?\\s*(.*)$`);
const Q_RE = /^(?:[-–ـ]\s*)?(\d{1,3})\s*[-–ـ.):]\s*(.*)$/;
const Q_PAREN_RE = /^\(\s*(\d{1,3})\s*\)\s*(.*)$/;
const NOISE_RE = /^(?:[(\[]?\s*\d+\s*(?:درجات|درجة)\s*[)\]]?|صفحة\s*\d+(?:\s*من\s*\d+)?|\d+\s*\/\s*\d+)$/;
const END_RE = /^[(\[]?\s*(?:انتهت الأسئلة|انتهت الاسئلة|مع تمنياتنا|مع أطيب)/;

function cleanPartTitle(t: string): string {
  return t
    .replace(/[(\[]?\s*\d+\s*(?:درجات|درجة)\s*[)\]]?/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:：\-–ـ]+|[\s]+$/g, "")
    .trim();
}

function parseBlock(
  first: string,
  rest: string[],
  ctx: { partTitle: string | null; defaultKind: QuestionKind | null },
): ImportedQuestion | null {
  let s = [first, ...rest].join(" ").replace(/\s+/g, " ").trim();
  if (!s) return null;

  // الإجابة الصحيحة المكتوبة في الملف: "الإجابة: ب" أو "الجواب: صح"
  let hint: { index: number | null; tf: 0 | 1 | null } = { index: null, tf: null };
  const hm = s.match(/(?:الإجابة الصحيحة|الاجابة الصحيحة|الإجابة|الاجابة|الجواب|الحل)\s*[:：]\s*(\S.{0,40})$/);
  if (hm && hm.index !== undefined) {
    const h = parseHint(hm[1]);
    if (h.index !== null || h.tf !== null) {
      hint = h;
      s = s.slice(0, hm.index).trim();
    }
  }

  // كلمات مشتتة (للفراغات)
  let distractors: string[] = [];
  const dm = s.match(/(?:كلمات مشتتة|الكلمات المشتتة|مشتتات|المشتتات)\s*[:：]\s*(.+)$/);
  if (dm && dm.index !== undefined) {
    distractors = splitList(dm[1]);
    s = s.slice(0, dm.index).trim();
  }

  // ───── خيارات (أ ب ج د) ─────
  let markers = findMarkers(s, [0, 1, 2, 3, 4]);
  if (markers.length < 2) {
    // ملفات PDF العربية قد تعكس ترتيب الخيارات في السطر الواحد: (د) ... (ج) ... (ب) ... (أ)
    for (let top = 4; top >= 1; top--) {
      const order = Array.from({ length: top + 1 }, (_, i) => top - i);
      const rev = findMarkers(s, order);
      if (rev.length >= 2) {
        markers = rev;
        break;
      }
    }
  }

  if (markers.length >= 2) {
    const stem = s.slice(0, Math.min(...markers.map((m) => m.start))).trim();
    const sorted = [...markers].sort((a, b) => a.start - b.start);
    const optsByLetter: { letter: number; text: string }[] = sorted.map((m, i) => ({
      letter: m.letter,
      text: s.slice(m.end, i + 1 < sorted.length ? sorted[i + 1].start : s.length).trim(),
    }));
    optsByLetter.sort((a, b) => a.letter - b.letter);

    const raw = optsByLetter.map((o) => o.text);
    const starred = raw.map((t) => t.includes("★"));
    const options = raw.map((t) => t.replace(/★/g, "").replace(/\s+/g, " ").trim());

    let correct: number | null = null;
    if (hint.index !== null && hint.index < options.length) correct = hint.index;
    const starCount = starred.filter(Boolean).length;
    if (correct === null && starCount === 1) correct = starred.indexOf(true);

    return {
      partTitle: ctx.partTitle,
      kind: "mcq",
      text: stem.replace(/★/g, "").trim(),
      options,
      correct,
      distractors: [],
      topic: "",
      points: 1,
    };
  }

  const text = s.replace(/★/g, "").trim();

  // ───── فراغات بصيغة [[كلمة]] ─────
  if (BLANK_SRC.test(text)) {
    return { partTitle: ctx.partTitle, kind: "blanks", text, options: [], correct: null, distractors, topic: "", points: 1 };
  }

  // ───── صح / خطأ ─────
  const emptyParen = /\(\s*\)|\[\s*\]/;
  if (ctx.defaultKind === "tf" || emptyParen.test(text) || hint.tf !== null) {
    return {
      partTitle: ctx.partTitle,
      kind: "tf",
      text: text.replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s+/g, " ").trim(),
      options: [],
      correct: hint.tf,
      distractors: [],
      topic: "",
      points: 1,
    };
  }

  // سؤال بلا خيارات مفهومة: نعرضه للمعلم ليكمله
  return { partTitle: ctx.partTitle, kind: "mcq", text, options: [], correct: null, distractors: [], topic: "", points: 1 };
}

export function parseTextQuestions(raw: string): ImportResult {
  const warnings: string[] = [];
  const text = toLatinDigits(cleanText(raw));
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const questions: ImportedQuestion[] = [];
  let partTitle: string | null = null;
  let defaultKind: QuestionKind | null = null;
  let cur: { first: string; rest: string[] } | null = null;

  const flush = () => {
    if (!cur) return;
    const q = parseBlock(cur.first, cur.rest, { partTitle, defaultKind });
    if (q && q.text) questions.push(q);
    cur = null;
  };

  for (const line of lines) {
    if (END_RE.test(line)) break;
    if (NOISE_RE.test(line)) continue;

    const pm = line.match(PART_RE);
    if (pm) {
      flush();
      const title = cleanPartTitle(pm[2]);
      partTitle = title || `السؤال ${pm[1]}`;
      const t = title;
      defaultKind = /صح/.test(t) && /خط|خاطئ/.test(t) ? "tf" : null;
      continue;
    }

    const qm = line.match(Q_RE) ?? line.match(Q_PAREN_RE);
    if (qm) {
      flush();
      cur = { first: qm[2], rest: [] };
      continue;
    }

    if (cur) cur.rest.push(line);
    // أسطر قبل أول سؤال (عناوين المدرسة...) تُتجاهل
  }
  flush();

  // ملف بلا ترقيم: نقسم على الأسطر الفارغة (السطر الأول سؤال والباقي خيارات)
  if (questions.length === 0) {
    const blocks = toLatinDigits(cleanText(raw))
      .split(/\n\s*\n/)
      .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
      .filter((b) => b.length > 0);
    for (const b of blocks) {
      const [first, ...rest] = b;
      const needsLetters = rest.length >= 2 && !rest.some((r) => findMarkers(r, [0]).length > 0);
      const lettered = needsLetters ? rest.map((r, i) => `${["أ", "ب", "ج", "د", "هـ"][i] ?? ""}) ${r}`) : rest;
      const q = parseBlock(first, lettered, { partTitle: null, defaultKind: null });
      if (q && q.text.length > 3) questions.push(q);
    }
    if (questions.length) warnings.push("لم يُعثر على ترقيم للأسئلة، فُصلت الأسئلة حسب الأسطر الفارغة.");
  }

  if (questions.length === 0) warnings.push("لم يتم التعرف على أي سؤال في الملف. جرّب نموذج Excel الجاهز.");
  return { questions, warnings };
}

// ───────────────────────── الجداول (Excel / جداول Word) ─────────────────────────

const norm = (s: unknown) =>
  toLatinDigits(String(s ?? ""))
    .normalize("NFKC")
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

type ColMap = {
  text: number;
  kind: number;
  part: number;
  correct: number;
  distractors: number;
  points: number;
  topic: number;
  options: { col: number; letter: number }[];
};

function mapHeader(row: string[]): ColMap | null {
  const map: ColMap = { text: -1, kind: -1, part: -1, correct: -1, distractors: -1, points: -1, topic: -1, options: [] };
  row.forEach((cell, col) => {
    const h = norm(cell);
    if (!h) return;
    if (/^(?:نص )?(?:ال)?سؤال$|^question$|^text$/.test(h)) map.text = col;
    else if (/^(?:ال)?نوع|^type$|^kind$/.test(h)) map.kind = col;
    else if (/^(?:عنوان )?(?:ال)?قسم$|^part$|^section$/.test(h)) map.part = col;
    else if (/(?:ال)?اجابه|(?:ال)?جواب|answer|correct/.test(h)) map.correct = col;
    else if (/مشتت|distractor/.test(h)) map.distractors = col;
    else if (/(?:ال)?درجه|points|marks/.test(h)) map.points = col;
    else if (/(?:ال)?محور|(?:ال)?موضوع|topic/.test(h)) map.topic = col;
    else {
      const m = h.match(/^(?:(?:ال)?(?:خيار|اختيار)|option|choice)?\s*([ابجدهو]|ه?ـ|[a-f]|[1-6])$/);
      if (m) {
        const l = m[1] === "ا" ? 0 : letterIndex(m[1] === "ب" ? "ب" : m[1]);
        const d = /^[1-6]$/.test(m[1]) ? Number(m[1]) - 1 : l;
        if (d >= 0 && /(?:خيار|اختيار|option|choice)|^[ابجدهa-f1-6]$/.test(h)) map.options.push({ col, letter: d });
      }
    }
  });
  return map.text >= 0 ? map : null;
}

function kindFromCell(cell: string): QuestionKind | null {
  const k = norm(cell);
  if (!k) return null;
  if (/فراغ|اكمل|املا|blank|fill/.test(k)) return "blanks";
  if (/(?:صح|خطا)|^tf$|true|boolean/.test(k)) return "tf";
  if (/اختيار|متعدد|mcq|choice|multiple/.test(k)) return "mcq";
  return null;
}

export function parseRows(rows: string[][]): ImportResult {
  const warnings: string[] = [];
  let headerIdx = -1;
  let map: ColMap | null = null;
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const m = mapHeader(rows[i] ?? []);
    if (m) {
      headerIdx = i;
      map = m;
      break;
    }
  }
  if (!map) return { questions: [], warnings: ["لم يُعثر على صف العناوين (يجب وجود عمود باسم «السؤال»). حمّل النموذج الجاهز من الزر أعلاه."] };

  const opts = [...map.options].sort((a, b) => a.letter - b.letter);
  const questions: ImportedQuestion[] = [];
  let partTitle: string | null = null;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const cell = (c: number) => (c >= 0 ? String(row[c] ?? "").replace(/\s+/g, " ").trim() : "");
    const text = cell(map.text);
    if (!text) continue;

    const pt = cell(map.part);
    if (pt) partTitle = pt;

    const options = opts.map((o) => cell(o.col)).filter((x) => x.length > 0);
    const correctCell = cell(map.correct);
    const hint = parseHint(correctCell);
    const explicit = kindFromCell(cell(map.kind));

    let kind: QuestionKind;
    if (explicit) kind = explicit;
    else if (BLANK_SRC.test(text)) kind = "blanks";
    else if (options.length >= 2) kind = "mcq";
    else if (hint.tf !== null) kind = "tf";
    else kind = "mcq";

    let correct: number | null = null;
    if (kind === "tf") correct = hint.tf;
    else if (kind === "mcq") {
      if (hint.index !== null && hint.index < options.length) correct = hint.index;
      else if (correctCell) {
        const i = options.findIndex((o) => norm(o) === norm(correctCell));
        if (i >= 0) correct = i;
      }
    }

    const pts = Number(toLatinDigits(cell(map.points)));
    questions.push({
      partTitle,
      kind,
      text,
      options: kind === "mcq" ? options : [],
      correct,
      distractors: kind === "blanks" ? splitList(cell(map.distractors)) : [],
      topic: cell(map.topic),
      points: Number.isFinite(pts) && pts >= 1 && pts <= 10 ? Math.round(pts) : 1,
    });
  }

  if (questions.length === 0) warnings.push("صف العناوين موجود لكن لا توجد أسئلة تحته.");
  return { questions, warnings };
}
