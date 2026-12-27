// Havaya ve günün vaktine göre değişen manzara. Süsleme olduğu için ekran okuyucudan gizlidir.
import { useId } from 'react';
import type { SkyKind, SkyPhase } from './skyScene';
import './WeatherScene.css';

const STARS = [[8, 12], [17, 30], [26, 9], [34, 24], [43, 14], [52, 34], [61, 8], [69, 27], [77, 13], [86, 31], [93, 18], [13, 46], [38, 44], [57, 50], [81, 47]];
// Bulutların yeri: sol %, üst %, genişlik %
const PUFFS: Partial<Record<SkyKind, number[][]>> = {
  partly: [[54, 8, 44], [-10, 30, 40], [72, 38, 36]],
  cloudy: [[-14, -6, 66], [34, -10, 74], [70, 14, 52], [8, 22, 58], [46, 32, 60], [-20, 40, 50]],
};
const HEAVY = [[-16, -12, 74], [30, -14, 82], [66, 4, 60], [2, 12, 66], [44, 20, 66]];

export default function WeatherScene({ kind, phase, className = '', sun = true, land = true, still = false }: {
  kind: SkyKind; phase: SkyPhase; className?: string; sun?: boolean; land?: boolean; still?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const open = kind === 'clear' || kind === 'partly';
  const puffs = kind === 'clear' || kind === 'fog' ? [] : PUFFS[kind] ?? HEAVY;
  const wet = kind === 'rain' || kind === 'heavy' || kind === 'storm';
  return (
    <div className={`tp-sky is-${kind} at-${phase}${still ? ' is-still' : ''} ${className}`} aria-hidden="true">
      {open && phase === 'night' ? STARS.map(([x, y], i) => <i key={i} className="tp-sky-star" style={{ left: `${x}%`, top: `${y}%`, opacity: i % 3 ? .55 : .95 }} />) : null}
      {open ? <span className={`tp-sky-glow${sun ? ' has-disc' : ''}`} /> : null}
      {puffs.map(([x, y, w], i) => (
        <svg key={i} className="tp-sky-puff" viewBox="0 0 200 90" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, animationDelay: `${i * -7}s` }}>
          <defs><linearGradient id={`${id}c${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--puff)" /><stop offset="1" stopColor="var(--puff-low)" /></linearGradient></defs>
          <path fill={`url(#${id}c${i})`} d="M34 84C14 84 2 72 4 58c1-13 12-21 25-20C33 20 48 9 66 11c12 1 21 8 26 17 8-9 21-13 34-9 14 4 23 15 24 28 5-2 12-2 18 1 13 5 20 16 17 26-3 7-10 10-19 10Z" />
        </svg>
      ))}
      {kind === 'fog' ? [18, 40, 62].map((y, i) => <span key={y} className="tp-sky-fog" style={{ top: `${y}%`, animationDelay: `${i * -5}s` }} />) : null}
      {kind === 'storm' ? <span className="tp-sky-flash" /> : null}
      {land ? (
        <svg className="tp-sky-land" viewBox="0 0 400 110" preserveAspectRatio="none">
          <path fill="var(--hill-far)" d="M0 40C52 14 96 20 150 34s120-26 176-14c30 6 52 16 74 14v76H0Z" />
          <path fill="var(--hill-mid)" d="M0 62c70-26 128-14 190-8s140-18 210 2v54H0Z" />
          <path fill="var(--hill)" d="M0 84c84-18 160-14 226-12s118-8 174 2v36H0Z" />
          <g stroke="var(--row)" strokeWidth="2.4" fill="none">{[-30, 30, 90, 150, 210, 270, 330, 390, 450].map((x) => <path key={x} d={`M${200 + (x - 200) * .42} 77Q${200 + (x - 200) * .8} 92 ${200 + (x - 200) * 1.5} 112`} />)}</g>
        </svg>
      ) : null}
      {wet ? <span className="tp-sky-rain" /> : null}
      {kind === 'snow' ? <span className="tp-sky-snow" /> : null}
    </div>
  );
}
