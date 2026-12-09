import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { enableNativePushNotifications, isNativePushPlatform } from './nativePush';
import { enableNativeLocalReminders, nativeLocalSupported, testNativeLocalReminder } from './nativeLocalReminders';

// Bildirim izni teklifi (iPhone + Android).
// Önceki sürüm yalnız iPhone'da çıkıyordu ve "Şimdi değil" diyen kullanıcıya bir daha
// hiç sorulmuyordu; bu yüzden kullanıcıların çoğunun cihazı bildirim için kayıtlı değildi.
// Yeni kural: izin verilmemişse en fazla 3 kez, aralarında en az 5 gün olacak şekilde sorulur.
const STATE_KEY = 'tp:push-offer:v2';
const LEGACY_KEY = 'tp:local-reminder-offered:v1';
const MAX_ASKS = 3;
const RETRY_MS = 5 * 24 * 60 * 60 * 1000;

type OfferState = { asks: number; lastAt: number };

function readState(): OfferState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { asks: Number(parsed.asks) || 0, lastAt: Number(parsed.lastAt) || 0 };
    }
    // Eski sürümde "Şimdi değil" diyenler 1 kez sorulmuş sayılır; 5 gün sonra tekrar sorulur.
    if (localStorage.getItem(LEGACY_KEY) === '1') return { asks: 1, lastAt: 0 };
  } catch {
    // localStorage kapalı olabilir.
  }
  return { asks: 0, lastAt: 0 };
}

function writeState(state: OfferState) {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* no-op */ }
}

async function shouldOffer() {
  if (!isNativePushPlatform()) return false;
  const permission = await PushNotifications.checkPermissions();
  // İzin zaten verilmişse teklif gereksiz; kayıt NativePushBridge'de sessizce yenilenir.
  if (permission.receive === 'granted') return false;
  // Kullanıcı telefon ayarlarından kesin olarak reddettiyse sistem penceresi açılmaz.
  if (permission.receive === 'denied') return false;
  const state = readState();
  if (state.asks >= MAX_ASKS) return false;
  return Date.now() - state.lastAt >= RETRY_MS;
}

export default function NativeLocalReminderOffer() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isAndroid = Capacitor.getPlatform() === 'android';

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      void shouldOffer()
        .then((ok) => { if (alive && ok) setVisible(true); })
        .catch(() => undefined);
    }, 2500);
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);

  if (!visible) return null;

  const later = () => {
    const state = readState();
    writeState({ asks: state.asks + 1, lastAt: Date.now() });
    setVisible(false);
  };

  const enable = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (nativeLocalSupported()) {
        // iPhone: haftalık yerel hatırlatma + sunucu bildirimleri aynı izinle açılır.
        await enableNativeLocalReminders();
        await testNativeLocalReminder().catch(() => undefined);
      }
      await enableNativePushNotifications();
      writeState({ asks: MAX_ASKS, lastAt: Date.now() });
      setVisible(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bildirim ayarı açılamadı.');
    } finally { setBusy(false); }
  };

  return <aside role="dialog" aria-label="TarlaPusula bildirim izni"
    style={{position:'fixed',left:'max(12px, env(safe-area-inset-left))',right:'max(12px, env(safe-area-inset-right))',
      bottom:'calc(18px + env(safe-area-inset-bottom))',zIndex:4000,padding:18,borderRadius:18,
      border:'1px solid #e4e4e7',boxShadow:'0 14px 40px rgba(0,0,0,.18)',background:'#ffffff',color:'#111111',
      maxWidth:430,margin:'0 auto',fontFamily:'inherit'}}>
    <strong style={{fontSize:17}}>🔔 Tarlan için uyarıları aç</strong>
    <p style={{fontSize:14,lineHeight:1.55,margin:'8px 0',color:'#333333'}}>
      Don, yağış, ilaçlama zamanı ve uydu değişikliklerinde {isAndroid ? 'telefonuna' : 'iPhone’una'} haber verelim.
    </p>
    {error && <p role="alert" style={{color:'#b42318',fontSize:13}}>{error}</p>}
    <div style={{display:'flex',gap:9}}>
      <button type="button" disabled={busy} onClick={() => void enable()}
        style={{flex:1,border:0,borderRadius:12,padding:12,color:'#ffffff',background:'#111111',fontWeight:800,fontSize:15}}>
        {busy ? 'Açılıyor…' : 'Bildirimleri aç'}
      </button>
      <button type="button" onClick={later} disabled={busy}
        style={{border:'1px solid #d4d4d8',borderRadius:12,padding:12,background:'#ffffff',color:'#111111',fontWeight:700,fontSize:15}}>
        Şimdi değil
      </button>
    </div>
  </aside>;
}
