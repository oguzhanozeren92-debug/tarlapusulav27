import { Camera } from 'lucide-react';
import { POINT_RULES } from '../../../gamification/useGamificationStore';
import './HomePhotoDiagnosisCard.css';

/** Ana sayfada haritanın hemen altında duran fotoğrafla teşhis girişi. */
export default function HomePhotoDiagnosisCard({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="tp-photo-card" aria-labelledby="tp-photo-card-title">
      <img src="/feature-discovery/ai.jpg" alt="" loading="lazy" decoding="async" />
      <div>
        <h2 id="tp-photo-card-title">Yaprakta leke mi gördün?</h2>
        <p>Fotoğrafını çek, olası hastalık veya zararlıyı Pusula incelesin. Günde 5 inceleme ücretsiz.</p>
      </div>
      <button type="button" onClick={onOpen}>
        <Camera size={20} aria-hidden="true" />
        Fotoğraf çek, {POINT_RULES.PEST_ANALYSIS.points} puan kazan
      </button>
    </section>
  );
}
