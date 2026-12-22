import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalScrollerProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  scrollStep?: number;
  compact?: boolean;
  /** Pass any primitive key that changes when the items inside change (e.g. tab or item count) */
  depsKey?: string | number;
  ariaLabel?: string;
}

/**
 * Desktop- and touch-friendly horizontal scroller:
 * - Clickable Left/Right chevron buttons whenever content overflows
 * - Vertical mouse-wheel smoothly scrolls horizontally (and prevents 3D camera zoom)
 * - Subtle draggable horizontal scrollbar on PC
 */
export const HorizontalScroller: React.FC<HorizontalScrollerProps> = ({
  children,
  className = '',
  contentClassName = 'flex gap-2 pb-1.5',
  scrollStep = 280,
  compact = false,
  depsKey,
  ariaLabel = 'Lista desplazable horizontalmente',
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setHasOverflow(maxScroll > 6);
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollState();
    const raf = requestAnimationFrame(updateScrollState);

    const onWheel = (e: WheelEvent) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;
      e.preventDefault();
      e.stopPropagation();
      el.scrollLeft += delta;
      updateScrollState();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollState);
      ro.observe(el);
    }

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, depsKey]);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * scrollStep, behavior: 'smooth' });
  };

  const btnBase = compact
    ? 'h-7 w-6 rounded-lg'
    : 'h-12 w-7 sm:w-8 rounded-xl self-center';

  return (
    <div className={`relative flex items-center gap-1 min-w-0 ${className}`}>
      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByDir(-1)}
          disabled={!canLeft}
          aria-label={`Desplazar izquierda (${ariaLabel})`}
          title="Desplazar a la izquierda (o usa la rueda del ratón)"
          className={`${btnBase} shrink-0 flex items-center justify-center bg-slate-800/90 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-600/70 text-amber-300 hover:text-amber-200 transition cursor-pointer shadow-md`}
        >
          <ChevronLeft className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      )}

      <div
        ref={scrollerRef}
        aria-label={ariaLabel}
        className={`flex-1 min-w-0 overflow-x-auto thin-scrollbar ${contentClassName}`}
      >
        {children}
      </div>

      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByDir(1)}
          disabled={!canRight}
          aria-label={`Desplazar derecha (${ariaLabel})`}
          title="Desplazar a la derecha (o usa la rueda del ratón)"
          className={`${btnBase} shrink-0 flex items-center justify-center bg-slate-800/90 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-600/70 text-amber-300 hover:text-amber-200 transition cursor-pointer shadow-md`}
        >
          <ChevronRight className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </button>
      )}
    </div>
  );
};
