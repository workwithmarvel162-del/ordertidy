import { useEffect, useRef, useState } from 'react';

const DWELL_MS = 1200;

/**
 * Decorative translucent wordmark above the footer text. It only appears
 * after the footer area has stayed in view for a moment, so simply scrolling
 * past it reveals nothing. Purely visual: hidden from assistive tech.
 */
export function FooterBrandReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          timer = setTimeout(() => setRevealed(true), DWELL_MS);
        } else {
          if (timer) clearTimeout(timer);
          setRevealed(false);
        }
      },
      { threshold: 0.75 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none select-none overflow-hidden">
      <p
        className={`text-center text-5xl font-black leading-none tracking-tighter text-brand transition-opacity duration-[2500ms] ease-out sm:text-6xl ${
          revealed ? 'opacity-[0.08]' : 'opacity-0'
        }`}
      >
        OrderTidy
      </p>
    </div>
  );
}
