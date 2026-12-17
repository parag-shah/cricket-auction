import { useLayoutEffect, useRef, useState } from 'react';

interface Props {
  name: string;
  female: boolean;
}

const PROBE_PX = 100;
const MIN_PX = 34;

/**
 * Player name sized to fill the width it is given: short names grow, long names
 * shrink to stay on one line, down to a floor after which they wrap.
 */
const FitName = ({ name, female }: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<number | null>(null);

  useLayoutEffect(() => {
    const fit = () => {
      const available = box.current?.clientWidth ?? 0;
      const natural = probe.current?.getBoundingClientRect().width ?? 0;
      if (available === 0 || natural === 0) return;
      // never larger than the bid beside it; below the floor a long name wraps to
      // a second line instead of becoming small
      const max = Math.min(88, window.innerWidth * 0.054); // same as the bid amount
      const min = Math.max(MIN_PX, window.innerWidth * 0.03);
      setSize(Math.max(min, Math.min(max, Math.floor((PROBE_PX * available) / natural))));
    };
    fit();
    if (typeof ResizeObserver === 'undefined' || !box.current) return;
    const observer = new ResizeObserver(fit);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [name, female]);

  const content = (
    <>
      {name}
      {female && <span className="st-female">👩</span>}
    </>
  );

  return (
    <div ref={box} className="st-player st-fit" style={size ? { fontSize: size } : undefined}>
      <span ref={probe} className="st-fit-probe" style={{ fontSize: PROBE_PX }} aria-hidden="true">
        {content}
      </span>
      {content}
    </div>
  );
};

export default FitName;
