// Tarla durumu kartlarının ortak görsel dili: önce rakam ve şekil, uzun açıklama kapalı bölümde.
import type { ReactNode } from 'react';
import './VisualKit.css';

export type Tone = 'ok' | 'watch' | 'bad' | 'info';
type Clean<T> = T | null | undefined | false;
const keep = <T,>(items: Array<Clean<T>>) => items.filter(Boolean) as T[];

export function Visual({ tone, label, children }: { tone?: Tone; label?: string; children: ReactNode }) {
  return <section className={`tp-v${tone ? ` is-${tone}` : ''}`} aria-label={label}>{children}</section>;
}

export function VisualHead({ kicker, title, onRefresh, busy }: { kicker: string; title: string; onRefresh?: () => void; busy?: boolean }) {
  return (
    <header className="tp-v-head">
      <div><small>{kicker}</small><strong>{title}</strong></div>
      {onRefresh ? <button type="button" className="tp-v-btn" onClick={onRefresh} disabled={busy}>{busy ? 'Bakılıyor…' : 'Yenile'}</button> : null}
    </header>
  );
}

export function Chips({ items }: { items: Array<Clean<string>> }) {
  const list = keep(items);
  return list.length ? <div className="tp-v-chips">{list.map((c) => <span key={c}>{c}</span>)}</div> : null;
}

export type Tile = { label: string; value: string; sub?: string | null; big?: boolean; tone?: Tone };
export function Tiles({ items }: { items: Array<Clean<Tile>> }) {
  const list = keep(items);
  return list.length ? (
    <dl className="tp-v-tiles">
      {list.map((t) => (
        <div key={t.label} className={`${t.big ? 'is-big' : ''}${t.tone ? ` is-${t.tone}` : ''}`}>
          <dt>{t.label}</dt><dd>{t.value}</dd>{t.sub ? <small className="tp-v-sub">{t.sub}</small> : null}
        </div>
      ))}
    </dl>
  ) : null;
}

/** Doluluk çubuğu; `mark` verilirse sınır çizgisi ve etiketi gösterilir. */
export function Gauge({ label, value, percent, mark, markLabel, tone }: {
  label: string; value: string; percent: number; mark?: number | null; markLabel?: string; tone?: Tone;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  return (
    <div className={`tp-v-gauge${tone ? ` is-${tone}` : ''}`}>
      <div className="tp-v-gauge-top"><span>{label}</span><strong>{value}</strong></div>
      <div className="tp-v-gauge-bar" aria-hidden="true">
        <i style={{ width: `${clamp(percent)}%` }} />
        {mark !== null && mark !== undefined ? <b style={{ left: `${clamp(mark)}%` }} /> : null}
      </div>
      {mark !== null && mark !== undefined && markLabel ? <small>{markLabel}</small> : null}
    </div>
  );
}

export type Cell = { key: string; top: string; value: string; sub?: string | null; tone?: Tone | 'wet' };
export function Strip({ title, items }: { title: string; items: Cell[] }) {
  return items.length ? (
    <div className="tp-v-strip">
      <span>{title}</span>
      <ol style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((c) => <li key={c.key} className={c.tone ? `is-${c.tone}` : undefined}><small>{c.top}</small><b>{c.value}</b>{c.sub ? <em>{c.sub}</em> : null}</li>)}
      </ol>
    </div>
  ) : null;
}

export function Tips({ items }: { items: Array<Clean<string>> }) {
  const list = keep(items);
  return list.length ? <ul className="tp-v-tips">{list.map((t) => <li key={t}>{t}</li>)}</ul> : null;
}

export function More({ title = 'Nasıl hesaplandı?', children }: { title?: string; children: ReactNode }) {
  return <details className="tp-v-more"><summary>{title}</summary><div>{children}</div></details>;
}

export function Facts({ items }: { items: Array<{ label: string; value: string }> }) {
  return items.length ? <dl className="tp-v-facts">{items.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl> : null;
}

export const dayMonthYear = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso.slice(0, 10)}T12:00:00`));
export const weekday = (iso: string) => new Intl.DateTimeFormat('tr-TR', { weekday: 'short' }).format(new Date(`${iso.slice(0, 10)}T12:00:00`));
