// "+" ile yeni tarla eklenmek istenip puan yetmediğinde açılır:
// kaç puan kaldığını ve tarlayı açmanın yollarını (reklam, fotoğrafla teşhis, günlük giriş) gösterir.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, CalendarCheck, Check, CirclePlay, LockKeyhole, X } from 'lucide-react';
import { supabase } from '../../../supabaseClient';
import {
  POINT_RULES,
  canCreateField,
  refreshGamification,
  useGamificationStore,
} from '../../../gamification/useGamificationStore';
import { showRewardedAdAndClaim } from '../../../monetization/adRuntime';
import './FieldUnlockSheet.css';

const AD = POINT_RULES.WATCH_AD;
const number = (value: number) => value.toLocaleString('tr-TR');

function turkeyDayStart() {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  return new Date(`${day}T00:00:00+03:00`).toISOString();
}

type Props = {
  open: boolean;
  fieldCount: number;
  onClose: () => void;
  onAddField: () => void;
  onOpenPhotoDiagnosis: () => void;
};

export default function FieldUnlockSheet({ open, fieldCount, onClose, onAddField, onOpenPhotoDiagnosis }: Props) {
  const { points, unlockedFields } = useGamificationStore();
  const [adsToday, setAdsToday] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setMessage('');
    void refreshGamification().catch(() => undefined);
    void supabase
      .from('ad_reward_claims')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', turkeyDayStart())
      .then(({ count }) => { if (alive) setAdsToday(count ?? 0); });
    return () => { alive = false; };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const gate = canCreateField(fieldCount, points, unlockedFields);
  const required = gate.requiredPoints ?? 0;
  const remaining = gate.remainingPoints ?? 0;
  const progress = gate.allowed || !required ? 100 : Math.min(100, Math.round((points / required) * 100));
  const adsNeeded = Math.ceil(remaining / AD.points);
  const adsSupported = Boolean(window.TarlaPusulaAds?.showRewarded);
  const adLimitReached = adsToday >= AD.dailyLimit;

  const watchAd = async () => {
    if (busy || adLimitReached) return;
    setBusy(true);
    setMessage('');
    try {
      const { completed, claim, reason } = await showRewardedAdAndClaim('points_hub');
      if (!completed) {
        setMessage(reason === 'unavailable'
          ? 'Şu an gösterilecek reklam yok. Biraz sonra tekrar dene.'
          : 'Reklam sonuna kadar izlenmediği için puan eklenmedi.');
      } else if (claim?.awarded) {
        setAdsToday(claim.dailyCount);
        setMessage(`+${claim.awardedPoints} puan eklendi.`);
      } else if (claim?.reason === 'daily_limit') {
        setAdsToday(claim.dailyLimit);
        setMessage('Bugünkü reklam hakkın doldu. Yarın devam edebilirsin.');
      } else {
        setMessage('Reklamı izledin, puanın işleniyor. Birkaç dakika içinde hesabında görünür.');
      }
      await refreshGamification().catch(() => undefined);
    } catch {
      setMessage('Reklam açılamadı. İnternet bağlantını kontrol edip tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="tp-unlock-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="tp-unlock" role="dialog" aria-modal="true" aria-labelledby="tp-unlock-title">
        <header>
          <span className={gate.allowed ? 'is-open' : ''} aria-hidden="true">
            {gate.allowed ? <Check size={22} /> : <LockKeyhole size={22} />}
          </span>
          <h2 id="tp-unlock-title">
            {gate.allowed
              ? `${gate.nextFieldNumber}. tarla hakkın açıldı`
              : `${gate.nextFieldNumber}. tarla için ${number(remaining)} puan kaldı`}
          </h2>
          <button type="button" aria-label="Kapat" onClick={onClose}><X size={20} /></button>
        </header>

        <div className="tp-unlock-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <i style={{ width: `${progress}%` }} />
        </div>
        {!gate.allowed ? <p className="tp-unlock-count">{number(points)} / {number(required)} puan. Puanın harcanmaz, birikir.</p> : null}

        {gate.allowed ? (
          <button type="button" className="tp-unlock-main" onClick={onAddField}>Yeni tarlamı ekle</button>
        ) : (
          <>
            {adsSupported ? (
              <button type="button" className="tp-unlock-main" disabled={busy || adLimitReached} onClick={() => void watchAd()}>
                <CirclePlay size={20} aria-hidden="true" />
                {busy ? 'Reklam hazırlanıyor…' : adLimitReached ? 'Bugünkü reklam hakkın doldu' : `Reklam izle, ${AD.points} puan kazan`}
              </button>
            ) : null}
            {adsSupported && !adLimitReached ? (
              <p className="tp-unlock-hint">
                {adsNeeded <= 10 ? `${adsNeeded} reklamla açılır. ` : ''}Bugün {AD.dailyLimit - adsToday} hakkın var.
              </p>
            ) : null}
            <h3>{adsSupported ? 'Reklamsız da kazanabilirsin' : 'Nasıl puan kazanırsın?'}</h3>
            <ul>
              <li>
                <button type="button" onClick={onOpenPhotoDiagnosis}>
                  <Camera size={20} aria-hidden="true" /><span>Bitkinin fotoğrafını incelet</span><b>+{POINT_RULES.PEST_ANALYSIS.points}</b>
                </button>
              </li>
              <li><div><CalendarCheck size={20} aria-hidden="true" /><span>Her gün uygulamaya gir</span><b>+{POINT_RULES.DAILY_LOGIN.points}</b></div></li>
            </ul>
          </>
        )}
        {message ? <p className="tp-unlock-message" role="status">{message}</p> : null}
      </section>
    </div>,
    document.body,
  );
}
