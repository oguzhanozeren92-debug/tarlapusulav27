// Henüz tarlası olmayan kullanıcının ana ekranı. Form dayatmaz: ne kazanacağını gösterir,
// tarla istemeyen bölümleri açar, iki bölüm gezdikten sonra bir kez tarla eklemeyi önerir.
import { useEffect, useState } from 'react';
import { CalendarCheck, ChevronRight, CloudSun, Leaf, Menu, Plus } from 'lucide-react';
import type { Screen } from '../../types';
import { useHomeProfile } from '../../features/home/hooks/useHomeProfile';
import ClassicBottomNav from '../../components/ClassicBottomNav';
import uydu from '../../assets/ozet/uzaydan.webp';
import piyasa from '../../assets/rehber/hasat.webp';
import haber from '../../assets/haber/misirtarla.webp';
import rehber from '../../assets/rehber/ugurbocegi.webp';
import destek from '../../assets/rehber/ic/cuval.webp';
import './NoFieldHome.css';

const VISITS = 'tp_no_field_visits_v1';
const ASKED = 'tp_no_field_asked_v1';
const read = (key: string) => { try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; } };
const write = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* yalnız hatırlatma sıklığı */ } };

const OPEN: Array<{ screen: Screen; title: string; text: string; photo: string }> = [
  { screen: 'marketHub', title: 'Piyasa', text: 'Ürün, mazot, gübre', photo: piyasa },
  { screen: 'agendaHub', title: 'Haberler', text: 'Kısa ve anlaşılır', photo: haber },
  { screen: 'pestGuideHub', title: 'Rehber', text: 'Hastalık ve zararlı', photo: rehber },
  { screen: 'supportHub', title: 'Destekler', text: 'Ne kadar alırım?', photo: destek },
];

export default function NoFieldHome({ onAddField, setScreen, onOpenMenu }: { onAddField: () => void; setScreen: (screen: Screen) => void; onOpenMenu: () => void }) {
  const { profileName } = useHomeProfile();
  const first = profileName && profileName !== 'Çiftçi' ? profileName.trim().split(/\s+/)[0] : '';
  const [ask, setAsk] = useState(false);

  // Gezip geri dönene bir kez sorulur; "sonra" derse üç gün rahat bırakılır.
  useEffect(() => {
    const visits = read(VISITS).split(',').filter(Boolean);
    if (visits.length >= 2 && Date.now() - Number(read(ASKED) || 0) > 3 * 86_400_000) { setAsk(true); write(ASKED, String(Date.now())); }
  }, []);
  const go = (screen: Screen) => {
    write(VISITS, [...new Set([...read(VISITS).split(',').filter(Boolean), String(screen)])].join(','));
    setScreen(screen);
  };

  return (
    <div className="tp-nf">
      <main>
        <header className="tp-nf-head">
          <button type="button" onClick={onOpenMenu} aria-label="Menüyü aç"><Menu size={23} strokeWidth={2.3} /></button>
          <div><h1>{first ? `Merhaba ${first}` : 'Hoş geldin'}</h1><p>İstediğin gibi gez, acelesi yok.</p></div>
        </header>

        <section className="tp-nf-field">
          <img src={uydu} alt="" />
          <div className="tp-nf-field-top"><span>Tarlan burada görünecek</span></div>
          <div className="tp-nf-field-body">
            <h2>Tarlanı ekle, gerisini ben takip edeyim</h2>
            <ul>
              <li><i className="is-green"><Leaf size={19} strokeWidth={2.4} /></i>Uydudan yeşilliğine bakarım</li>
              <li><i className="is-blue"><CloudSun size={19} strokeWidth={2.4} /></i>Don ve yağışı önceden söylerim</li>
              <li><i className="is-amber"><CalendarCheck size={19} strokeWidth={2.4} /></i>Sulama, gübre, ilaç zamanını hatırlatırım</li>
            </ul>
            <button type="button" onClick={onAddField}><Plus size={21} strokeWidth={2.8} /> Tarlamı ekle</button>
            <small>Birkaç dakika sürer. Haritada parmağınla çizersin, tapu gerekmez.</small>
          </div>
        </section>

        <h2 className="tp-nf-title">Tarla eklemeden de kullan</h2>
        <div className="tp-nf-grid">
          {OPEN.map((item) => (
            <button key={item.screen} type="button" onClick={() => go(item.screen)}>
              <img src={item.photo} alt="" loading="lazy" /><b>{item.title}</b><span>{item.text}</span>
            </button>
          ))}
        </div>
        <button type="button" className="tp-nf-ask" onClick={() => go('aiAnalysis')}><span><b>Pusula’ya sor</b>Yaprağın fotoğrafını çek, birlikte bakalım</span><ChevronRight size={22} /></button>
      </main>

      {ask ? (
        <div className="tp-nf-layer" onMouseDown={(e) => { if (e.target === e.currentTarget) setAsk(false); }}>
          <section role="dialog" aria-modal="true" aria-label="Tarla ekle">
            <h2>Biraz gezdin, nasıl buldun?</h2>
            <p>Tarlanı eklersen buradaki bilgiler senin ürününe ve köyüne göre gelir.</p>
            <button type="button" className="is-main" onClick={onAddField}>Tarlamı ekle</button>
            <button type="button" onClick={() => setAsk(false)}>Sonra</button>
          </section>
        </div>
      ) : null}
      <ClassicBottomNav activeScreen="home" setScreen={setScreen} />
    </div>
  );
}
