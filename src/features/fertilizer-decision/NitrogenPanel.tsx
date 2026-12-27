import type { ReactNode } from 'react';
import type { NitrogenView } from './nitrogenView';
import './NitrogenPanel.css';

export type NitrogenStep = { from: number; to: number; share: string; name: string; label: string };
const LETTERS = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'];
const covers = (s: NitrogenStep, m: number) => (s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to);

export default function NitrogenPanel({ view, steps, month, editor }: {
  view: NitrogenView; steps: NitrogenStep[]; month: number; editor?: ReactNode;
}) {
  const t = view.table;
  return (
    <div className="tp-n-panel">
      {view.chips.length ? <div className="tp-n-chips">{view.chips.map((c) => <span key={c}>{c}</span>)}</div> : null}
      {view.message ? <p>{view.message}</p> : null}
      {t ? (
        <table className="tp-n-table">
          <thead><tr><th scope="col">{t.unit}</th>{t.columns.map((c) => <th scope="col" key={c}>{c}</th>)}</tr></thead>
          <tbody>{t.rows.map((r) => (
            <tr key={r.label} className={r.main ? 'is-main' : undefined}><th scope="row">{r.label}</th>{r.values.map((v, i) => <td key={i}>{v}</td>)}</tr>
          ))}</tbody>
        </table>
      ) : null}
      {editor}
      {t && steps.length ? (
        <div className="tp-n-when">
          <div className="tp-n-months" aria-hidden="true">
            {LETTERS.map((l, i) => <i key={i} className={`${steps.some((s) => covers(s, i + 1)) ? 'is-on' : ''}${i + 1 === month ? ' is-now' : ''}`}>{l}</i>)}
          </div>
          <ol className="tp-n-steps">{steps.map((s) => (
            <li key={`${s.from}-${s.name}`} className={covers(s, month) ? 'is-now' : undefined}><b>{s.share}</b><span><strong>{s.label}</strong><small>{s.name}</small></span></li>
          ))}</ol>
        </div>
      ) : null}
      {view.tips.length ? <ul className="tp-n-tips">{view.tips.map((x) => <li key={x}>{x}</li>)}</ul> : null}
    </div>
  );
}
