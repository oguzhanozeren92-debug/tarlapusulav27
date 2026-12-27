// Yan menünün üst bölümü: logo, karşılama ve seviye çubuklu Pusula Puanı.
import { ChevronRight, Star, X } from 'lucide-react';
import type { GamificationState } from '../gamification/useGamificationStore';
import emblem from '../assets/pusula/emblem-silver.webp';
import './DrawerHero.css';

const LEVELS = ['Başlangıç', 'Saha Üreticisi', 'Usta Üretici'];

export default function DrawerHero({ name, points, progress, onClose, onOpenPoints }: {
  name: string;
  points: number | null;
  progress: Pick<GamificationState, 'status' | 'unlockedFields' | 'nextFieldNumber' | 'remainingToNext' | 'progressPercent'>;
  onClose: () => void;
  onOpenPoints: () => void;
}) {
  const ready = progress.status === 'ready';
  const level = Math.max(1, Math.min(LEVELS.length, progress.unlockedFields));
  const percent = Math.max(0, Math.min(100, progress.progressPercent));
  const hint = !ready ? 'Puan geçmişi ve seviyeler'
    : progress.nextFieldNumber !== null && progress.remainingToNext > 0
      ? `${progress.remainingToNext.toLocaleString('tr-TR')} P sonra ${progress.nextFieldNumber}. tarla açılır`
      : 'Tarla haklarının hepsi açık';

  return (
    <header className="tp-dh">
      <svg className="tp-dh-sky" viewBox="0 0 360 250" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
        <defs>
          <radialGradient id="tpDhGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".35" stopColor="#dfe8f2" stopOpacity=".16" /><stop offset="1" stopColor="#dfe8f2" stopOpacity="0" /></radialGradient>
          <linearGradient id="tpDhRim" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".62" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity=".1" /></linearGradient>
          <radialGradient id="tpDhPlanet" cx="38%" cy="20%" r="80%"><stop offset="0" stopColor="#2b3138" /><stop offset=".45" stopColor="#12161a" /><stop offset="1" stopColor="#07090b" /></radialGradient>
        </defs>
        {[[196, 30], [228, 74], [262, 22], [300, 58], [334, 18], [150, 16], [345, 92], [214, 116], [112, 34]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 0.8 : 1.2} fill="#fff" opacity={i % 2 ? 0.35 : 0.6} />)}
        <circle cx="318" cy="104" r="92" fill="url(#tpDhGlow)" />
        <circle cx="392" cy="196" r="118" fill="url(#tpDhPlanet)" />
        <circle cx="392" cy="196" r="118" fill="none" stroke="url(#tpDhRim)" strokeWidth="1.6" />
        <ellipse cx="392" cy="196" rx="206" ry="150" fill="none" stroke="#fff" strokeOpacity=".16" strokeDasharray="2 5" transform="rotate(-24 392 196)" />
        <g className="tp-dh-sat" transform="translate(236 62) rotate(-24)" fill="#e8edf2">
          <rect x="-3.5" y="-3" width="7" height="6" rx="1" /><rect x="-15" y="-2.6" width="9.5" height="5.2" rx=".6" opacity=".7" /><rect x="5.5" y="-2.6" width="9.5" height="5.2" rx=".6" opacity=".7" />
        </g>
      </svg>

      <div className="tp-dh-bar">
        <span className="tp-dh-word">TarlaPusula</span>
        <button type="button" className="tp-dh-x" onClick={onClose} aria-label="Menüyü kapat"><X size={18} strokeWidth={2.2} aria-hidden="true" /></button>
      </div>

      <div className="tp-dh-who">
        <img src={emblem} alt="" width={64} height={64} draggable={false} />
        <div><small>Hoş geldin</small><strong>{name}</strong></div>
      </div>

      <button type="button" className="tp-dh-points" onClick={onOpenPoints} aria-label="Pusula puanı, seviyeler ve puan geçmişini aç">
        <span className="tp-dh-row">
          <span className="tp-dh-star" aria-hidden="true"><Star size={17} fill="currentColor" strokeWidth={1.6} /></span>
          <span className="tp-dh-level"><small>Pusula Puanı</small><b>{ready ? LEVELS[level - 1] : 'Seviyen'}</b></span>
          <span className="tp-dh-total">{points === null ? '—' : points.toLocaleString('tr-TR')}<em>P</em></span>
          <ChevronRight size={17} aria-hidden="true" />
        </span>
        {ready ? (
          <span className="tp-dh-steps" aria-hidden="true">
            {LEVELS.map((l, i) => <i key={l}><s style={{ width: i < level ? '100%' : i === level ? `${percent}%` : '0%' }} /></i>)}
          </span>
        ) : null}
        <span className="tp-dh-hint">{hint}</span>
      </button>
    </header>
  );
}
