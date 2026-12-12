"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BLANK_SPLIT, type Question } from "@/lib/exam";

type Words = (string | null)[];

/**
 * سؤال الفراغات بالسحب والإفلات.
 * - اسحب الكلمة من "بنك الكلمات" وأفلتها داخل الفراغ (يعمل بالماوس واللمس).
 * - بديل بدون سحب: اضغط الكلمة ثم اضغط الفراغ.
 * - للتراجع: اضغط الكلمة داخل الفراغ أو اسحبها خارجه لتعود إلى البنك.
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

  const [selected, setSelected] = useState<number | null>(null); // فهرس الكلمة المحددة في البنك
  const [drag, setDrag] = useState<{ word: string; x: number; y: number; tile: number | null } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  // مراجع للقيم الحالية حتى لا تتقادم داخل مستمعات الأحداث
  const wordsRef = useRef(words);
  const selectedRef = useRef(selected);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    wordsRef.current = words;
    selectedRef.current = selected;
    onChangeRef.current = onChange;
  });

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
    setSelected(null);
  }

  function clearBlank(blank: number) {
    const next = [...wordsRef.current];
    next[blank] = null;
    onChangeRef.current(next);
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
      // نقرة بدون سحب
      if (fromBlank !== null) {
        const sel = selectedRef.current;
        if (sel !== null) place(fromBlank, q.options[sel], null);
        else clearBlank(fromBlank);
      } else if (tile !== null) {
        setSelected((prev) => (prev === tile ? null : tile));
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
                        if (e.detail === 0) clearBlank(i); // تفعيل بلوحة المفاتيح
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
                      onClick={() => {
                        const sel = selectedRef.current;
                        if (sel !== null) place(i, q.options[sel], null);
                      }}
                      className={`inline-flex min-h-11 min-w-[6rem] items-center justify-center rounded-xl border-2 border-dashed px-4 py-1 text-sm font-semibold transition ${
                        hover === i
                          ? "border-teal-500 bg-teal-100 text-teal-800 ring-4 ring-teal-500/25"
                          : selected !== null
                            ? "animate-pulse border-teal-500 bg-teal-50 text-teal-700"
                            : "border-slate-400 bg-white text-slate-400"
                      }`}
                    >
                      {selected !== null ? "ضع هنا" : "اسحب هنا"}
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
          بنك الكلمات: اسحب الكلمة إلى الفراغ المناسب (أو اضغط الكلمة ثم اضغط الفراغ)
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
                  if (e.detail === 0) setSelected((prev) => (prev === t.i ? null : t.i)); // لوحة المفاتيح
                }}
                aria-pressed={selected === t.i}
                className={`cursor-grab touch-none select-none rounded-xl border-2 px-4 py-2 text-[16px] font-extrabold shadow-sm transition active:cursor-grabbing ${
                  drag?.tile === t.i ? "opacity-30" : ""
                } ${
                  selected === t.i
                    ? "border-amber-500 bg-amber-100 text-amber-900 ring-4 ring-amber-400/30"
                    : "border-teal-600 bg-teal-50 text-teal-900 hover:bg-teal-100"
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
