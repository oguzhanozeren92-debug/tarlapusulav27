// Ana sayfa · "Bugün" kartı
// Kararlar, görevler ve önemli bildirimler tek listede birleşir; yalnız en önemli 3 iş görünür.
// Ayrıntılar mevcut ekranlarda açılır (Bugün penceresi, görevler, tarla durumu).
import { useMemo, useState } from 'react';
import { ChevronRight, ClipboardList, Gauge, ListTodo, X } from 'lucide-react';
import type { HomeSystemNotification, HomeTodayDecision } from '../../decision/types/homeDecision';
import type { FieldTask } from '../../tasks/services/fieldTasks.service';
import './HomeTodayCard.css';

type Tone = 'danger' | 'warn' | 'ok' | 'info' | 'pusula';
type Row = { key: string; tone: Tone; badge: string; title: string; detail: string; rank: number; open: () => void };

const KIND_BADGE: Record<string, { badge: string; tone: Tone; rank: number }> = {
  avoid: { badge: 'YAPMA', tone: 'danger', rank: 400 },
  do: { badge: 'YAP', tone: 'ok', rank: 300 },
  check: { badge: 'KONTROL ET', tone: 'warn', rank: 250 },
  upcoming: { badge: 'YAKLAŞIYOR', tone: 'info', rank: 150 },
  data: { badge: 'BİLGİ EKSİK', tone: 'info', rank: 50 },
};

function decisionKind(d: HomeTodayDecision) {
  if (d.kind) return d.kind;
  const text = `${d.title} ${d.detail}`.toLocaleLowerCase('tr-TR');
  if (/(ertele|kaçın|yapma|uygun değil|bekle)/.test(text)) return 'avoid';
  if (/(eksik|kaydını ekle|tamamla)/.test(text)) return 'data';
  if (/(kontrol|risk|şüphe|stres|takip)/.test(text)) return 'check';
  return 'do';
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function HomeTodayCard({
  fieldName,
  decisions,
  tasks,
  notifications,
  onOpenDecision,
  onOpenTask,
  onOpenAll,
  onOpenTasks,
  onOpenFieldStatus,
  onClose,
  pusulaItems = [],
}: {
  fieldName: string;
  decisions: HomeTodayDecision[];
  tasks: FieldTask[];
  notifications: HomeSystemNotification[];
  onOpenDecision: (d: HomeTodayDecision) => void;
  onOpenTask: (t: FieldTask) => void;
  onOpenAll: () => void;
  onOpenTasks: () => void;
  onOpenFieldStatus: () => void;
  onClose?: () => void;
  /** Pusula mesajları (PDF hazır, tarla olayı, Pusula notu, yeni yayın): listede en üstte durur. */
  pusulaItems?: Array<{ key: string; badge: string; title: string; detail: string; open: () => void; rank?: number }>;
}) {
  const [showAll, setShowAll] = useState(false);
  const openTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const seenTitles = new Set<string>();
    const push = (row: Row) => {
      const k = row.title.toLocaleLowerCase('tr-TR').trim();
      if (seenTitles.has(k)) return;
      seenTitles.add(k);
      out.push(row);
    };
    for (const d of decisions) {
      const meta = KIND_BADGE[decisionKind(d)] ?? KIND_BADGE.do;
      push({
        key: `d:${d.id}`, tone: meta.tone, badge: meta.badge, title: d.title, detail: d.detail,
        rank: meta.rank + Math.min(99, Number(d.priority) || 0) / 100, open: () => onOpenDecision(d),
      });
    }
    const today = todayIso();
    for (const t of openTasks) {
      const due = t.dueDate ? t.dueDate.slice(0, 10) : null;
      if (due && due > today) continue;
      push({
        key: `t:${t.id}`, tone: 'warn', badge: due && due < today ? 'GECİKTİ' : 'GÖREV',
        title: t.title, detail: t.description ?? '', rank: 280 + (due && due < today ? 10 : 0),
        open: () => onOpenTask(t),
      });
    }
    for (const n of notifications) {
      if (n.severity !== 'danger') continue;
      push({
        key: `n:${n.id}`, tone: 'danger', badge: 'ACİL', title: n.title, detail: n.detail, rank: 450,
        open: () => onOpenAll(),
      });
    }
    pusulaItems.forEach((item, index) => {
      push({ key: `p:${item.key}`, tone: 'pusula', badge: item.badge, title: item.title, detail: item.detail, rank: item.rank ?? 500 - index, open: item.open });
    });
    return out.sort((a, b) => b.rank - a.rank);
  }, [decisions, openTasks, notifications, onOpenDecision, onOpenTask, onOpenAll, pusulaItems]);

  const top = showAll ? rows : rows.slice(0, 3);

  return (
    <section className="tp-today-card" aria-label="Bugün ne yapmalısın">
      <header>
        <span aria-hidden="true"><ClipboardList size={18} /></span>
        <div>
          <small>BUGÜN · {fieldName}</small>
          <strong>{top.length ? 'Bugün yapman gerekenler' : 'Bugün acil bir iş yok'}</strong>
        </div>
        {onClose ? (
          <button type="button" className="tp-today-close" aria-label="Kapat" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </header>

      {top.length ? (
        <ul>
          {top.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={r.open}>
                <b className={`tone-${r.tone}`}>{r.badge}</b>
                <span>
                  <strong>{r.title}</strong>
                  {r.detail ? <em>{r.detail}</em> : null}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tp-today-empty">Tarlanda takip ettiğimiz bir sorun yok. Yeni bir gelişme olursa burada göreceksin.</p>
      )}

      <footer>
        <button type="button" onClick={onOpenFieldStatus}>
          <Gauge size={16} aria-hidden="true" /> Tarla durumu
        </button>
        <button type="button" onClick={onOpenTasks}>
          <ListTodo size={16} aria-hidden="true" /> Görevler{openTasks.length ? ` (${openTasks.length})` : ''}
        </button>
        {rows.length > 3 ? (
          <button type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll}>
            {showAll ? 'Daha az' : `Tümü (+${rows.length - 3})`}
          </button>
        ) : (
          <button type="button" onClick={onOpenAll}>Ayrıntı</button>
        )}
      </footer>
    </section>
  );
}
