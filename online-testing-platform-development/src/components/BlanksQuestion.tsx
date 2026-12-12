"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BLANK_SPLIT, type Question } from "@/lib/exam";

type Words = (string | null)[];

/**
 * سؤال الفراغات بالسحب والإفلات.
 * - اضغط على الكلمة فتنتقل مباشرة إلى أول فراغ فارغ.
 * - لاختيار فراغ معيّن: اضغط عليه أولاً ثم اضغط الكلمة.
 * - أو اسحب الكلمة وأفلتها داخل الفراغ المناسب (ماوس أو لمس).
 * - للتراجع: اضغط الكلمة داخل الفراغ، أو اسحبها خارجه لتعود إلى البنك.
 */
export default function BlanksQuestion({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: Words | null;
  onChange: (v: Words) => void;
}) {
  const segments = useMemo(() => q.text.split(BLANK_SPLIT), [q.text]);
  const count = segments.length - 1;
  const words = useMemo<Words>(() => Array.from({ length: count }, (_, i) => value?.[i] ?? null), [value, count]);

  const [active, setActive] = useState<number | null>(null); // فراغ اختاره الطالب ليضع فيه الكلمة
  const [drag, setDrag] = useState<{ word: string; x: number; y: number; tile: number | null } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  // مراجع للقيم الحالية حتى لا تتقادم داخل مستمعات الأحداث
  const wordsRef = useRef(words);
  const activeRef = useRef(active);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    wordsRef.current = words;
    activeRef.current = active;
    onChangeRef.current = onChange;
  });

  const nextEmpty = words.findIndex((w) => w === null);

  // الكلمات المتاحة في البنك (نخصم المستخدم منها، مع دعم تكرار الكلمة نفسها)
  const tiles = useMemo(() => {
    const placed = new Map<string, number>();
    words.forEach((w) => {
      if (w) placed.set(w, (placed.get(w) ?? 0) + 1);
    });
    return q.options.map((w, i) => {
      const c = placed.get(w) ?? 0;
      if (c > 0) {
        placed.set(w, c - 1);
        return { w, i, used: true };
      }
      return { w, i, used: false };
    });
  }, [q.options, words]);

  function place(blank: number, word: string, fromBlank: number | null) {
    const next = [...wordsRef.current];
    if (fromBlank !== null && fromBlank !== blank) next[fromBlank] = next[blank] ?? null;
    next[blank] = word;
    onChangeRef.current(next);
    setActive(null);
  }

  function clearBlank(blank: number) {
    const next = [...wordsRef.current];
    next[blank] = null;
    onChangeRef.current(next);
  }

  /** ضغطة على كلمة من البنك: تنتقل إلى الفراغ المختار، وإلا إلى أول فراغ فارغ */
  function autoPlace(word: string) {
    const cur = wordsRef.current;
    const a = activeRef.current;
    const target = a !== null && cur[a] === null ? a : cur.findIndex((w) => w === null);
    if (target < 0) return;
    place(target, word, null);
  }

  function blankAt(x: number, y: number): number | null {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-blank]");
    if (hit && hit.dataset.q === String(q.id)) return Number(hit.dataset.blank);
    return null;
  }

  function onPointerDown(e: React.PointerEvent<HTMLElement>, word: string, fromBlank: number | null, tile: number | null) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = e.currentTarget;
    const pid = e.pointerId;
    const sx = e.clientX;
    const sy = e.clientY;
    let dragging = false;
    try {
      el.setPointerCapture(pid);
    } catch {
      /* ignore */
    }

    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) dragging = true;
      if (dragging) {
        setDrag({ word, x: ev.clientX, y: ev.clientY, tile });
        setHover(blankAt(ev.clientX, ev.clientY));
      }
    };
    const cleanup = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      try {
        el.releasePointerCapture(pid);
      } catch {
        /* ignore */
      }
    };
    const up = (ev: PointerEvent) => {
      cleanup();
      setDrag(null);
      setHover(null);
      if (dragging) {
        const b = blankAt(ev.clientX, ev.clientY);
        if (b !== null) place(b, word, fromBlank);
        else if (fromBlank !== null) clearBlank(fromBlank); // أُفلتت خارج الفراغات: تعود للبنك
        return;
      }
      // ضغطة بدون سحب
      if (fromBlank !== null) {
        clearBlank(fromBlank); // إرجاع الكلمة للبنك ويصبح هذا الفراغ هو المختار
        setActive(fromBlank);
      } else if (tile !== null) {
        autoPlace(word);
      }
    };
    const cancel = () => {
      cleanup();
      setDrag(null);
      setHover(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
  }

  return (
    <div className="mt-3">
      <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <p className="text-[17px] font-bold leading-[3.4rem] text-slate-900">
          {segments.map((seg, i) => (
            <Fragment key={i}>
              {seg}
              {i < count && (
                <span data-q={q.id} data-blank={i} className="mx-1 inline-block align-middle">
                  {words[i] ? (
                    <button
                      type="button"
                      onPointerDown={(e) => onPointerDown(e, words[i] as string, i, null)}
                      onClick={(e) => {
                        if (e.detail === 0) {
                          clearBlank(i); // تفعيل بلوحة المفاتيح
                          setActive(i);
                        }
                      }}
                      title="اضغط لإرجاع الكلمة، أو اسحبها إلى فراغ آخر"
                      className={`inline-flex min-h-11 min-w-[6rem] cursor-grab touch-none select-none items-center justify-center rounded-xl border-2 px-4 py-1 text-[16px] font-extrabold transition ${
                        hover === i
                          ? "border-teal-500 bg-teal-100 text-teal-900 ring-4 ring-teal-500/25"
                          : "border-teal-700 bg-teal-700 text-white shadow-sm"
                      }`}
                    >
                      {words[i]}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActive((prev) => (prev === i ? null : i))}
                      className={`inline-flex min-h-11 min-w-[6rem] items-center justify-center rounded-xl border-2 border-dashed px-4 py-1 text-sm font-semibold transition ${
                        hover === i
                          ? "border-teal-500 bg-teal-100 text-teal-800 ring-4 ring-teal-500/25"
                          : active === i
                            ? "border-amber-500 bg-amber-50 text-amber-800 ring-4 ring-amber-400/30"
                            : active === null && nextEmpty === i
                              ? "border-teal-500 bg-teal-50/60 text-teal-700"
                              : "border-slate-400 bg-white text-slate-400"
                      }`}
                    >
                      {active === i ? "اختر كلمة" : "اسحب هنا"}
                    </button>
                  )}
                </span>
              )}
            </Fragment>
          ))}
        </p>
      </div>

      <div className="mt-3">
        <p className="mb-1.5 text-xs font-bold leading-6 text-slate-500">
          بنك الكلمات: اضغط الكلمة لتنتقل إلى أول فراغ، أو اسحبها إلى الفراغ المناسب. (لاختيار فراغ معيّن اضغط عليه أولاً ثم اضغط الكلمة)
        </p>
        <div className="flex min-h-16 flex-wrap gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-white p-3">
          {tiles.map((t) =>
            t.used ? (
              <span
                key={t.i}
                className="select-none rounded-xl border-2 border-dashed border-slate-200 px-4 py-2 text-[16px] font-bold text-slate-300"
              >
                {t.w}
              </span>
            ) : (
              <button
                key={t.i}
                type="button"
                onPointerDown={(e) => onPointerDown(e, t.w, null, t.i)}
                onClick={(e) => {
                  if (e.detail === 0) autoPlace(t.w); // تفعيل بلوحة المفاتيح
                }}
                className={`cursor-grab touch-none select-none rounded-xl border-2 border-teal-600 bg-teal-50 px-4 py-2 text-[16px] font-extrabold text-teal-900 shadow-sm transition hover:bg-teal-100 active:cursor-grabbing ${
                  drag?.tile === t.i ? "opacity-30" : ""
                }`}
              >
                {t.w}
              </button>
            ),
          )}
        </div>
      </div>

      {drag &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[200] rounded-xl bg-teal-700 px-4 py-2 text-[16px] font-extrabold text-white shadow-2xl ring-4 ring-teal-400/40"
            style={{ left: drag.x, top: drag.y, transform: "translate(-50%, -150%)" }}
          >
            {drag.word}
          </div>,
          document.body,
        )}
    </div>
  );
}
