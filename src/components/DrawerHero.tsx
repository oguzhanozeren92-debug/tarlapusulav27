// Yan menünün üst bölümü: logo, karşılama ve seviye çubuklu Pusula Puanı.
import { ChevronRight, Star, X } from 'lucide-react';
import type { GamificationState } from '../gamification/useGamificationStore';
import emblem from '../assets/pusula/emblem-silver.webp';
// NASA fotoğrafı S109E5707 (Hubble uzay teleskobu), siyah tona çevrildi; uydu ufka yaklaştırıldı.
import satellite from '../assets/pusula/drawer-satellite.webp';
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
      <img className="tp-dh-sky" src={satellite} alt="" aria-hidden="true" draggable={false} />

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
