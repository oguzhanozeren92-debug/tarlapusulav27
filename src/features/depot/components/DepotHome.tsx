// Depom: depo görseli ve özet → ürün ekleme → yapılacaklar → ürünler.
import { Camera, ChevronRight, MapPin, Minus, Package, PackagePlus, Pencil, Plus, Search, Trash2, TriangleAlert, Wheat } from 'lucide-react';
import warehouse from '../../../assets/depot/warehouse.webp';
import herbisit from '../../../assets/depot/kutu-herbisit.webp';
import fungisit from '../../../assets/depot/kutu-fungisit.webp';
import insektisit from '../../../assets/depot/kutu-insektisit.webp';
import akarisit from '../../../assets/depot/kutu-akarisit.webp';
import gubre from '../../../assets/depot/kutu-gubre.webp';
import ilac from '../../../assets/depot/kutu-ilac.webp';
import { TONE_LABEL, depotAmount, depotList, depotPercent, depotTodos, depotTone, linkedFields, type DepotFilter, type DepotProduct } from '../services/depotView';
import { KIND_LABEL, productKind } from '../services/productKind';
import './Depot.css';

export type DepotSheetMode = 'use' | 'add' | 'fields';
export type DepotField = { id: string; name: string; crop: string };
const BOX = { herbisit, fungisit, insektisit, akarisit, gubre, ilac };
export const depotImage = (p: DepotProduct) => BOX[productKind(p)];

export default function DepotHome<P extends DepotProduct>({ products, fields, loading, message, filter, search, onFilter, onSearch, onScan, onManual, onHarvest, onSheet, onEdit, onDelete, onField }: {
  products: P[]; fields: DepotField[]; loading: boolean; message: string; filter: DepotFilter; search: string;
  onFilter: (f: DepotFilter) => void; onSearch: (s: string) => void;
  onScan: () => void; onManual: () => void; onHarvest: () => void;
  onSheet: (mode: DepotSheetMode, product: P) => void; onEdit: (p: P) => void; onDelete: (p: P) => void; onField: (id: string) => void;
}) {
  const count = { all: products.length, ilac: products.filter((p) => p.category === 'ilac').length, gubre: products.filter((p) => p.category === 'gubre').length, low: products.filter((p) => depotTone(p) !== 'ok').length };
  const todos = depotTodos(products, fields);
  const list = depotList(products, filter, search);
  const first = loading && !products.length;
  const headline = first ? 'Depon açılıyor…' : !products.length ? 'Depon boş' : count.low ? `${count.low} ürün azalıyor` : 'Stoğun yeterli';
  const chips: Array<[DepotFilter, string]> = [['all', 'Hepsi'], ['ilac', 'İlaç'], ['gubre', 'Gübre'], ['low', 'Azalan']];

  return (
    <div className="tp-dp">
      <section className="tp-dp-hero" aria-label="Depo özeti">
        <img src={warehouse} alt="" draggable={false} />
        <div>
          <small>Depom</small>
          <h1>{headline}</h1>
          <p>{products.length ? `${products.length} ürün kayıtlı` : first ? '' : 'İlk ürününü aşağıdan ekle'}</p>
        </div>
      </section>

      <section className="tp-dp-add" aria-label="Depoya ekle">
        <button type="button" className="is-scan" onClick={onScan}><span><Camera size={22} aria-hidden="true" /></span>Etiketi tara</button>
        <button type="button" className="is-manual" onClick={onManual}><span><PackagePlus size={22} aria-hidden="true" /></span>Elle ekle</button>
        <button type="button" className="is-harvest" onClick={onHarvest}><span><Wheat size={22} aria-hidden="true" /></span>Hasat getir</button>
      </section>

      {message ? <p className="tp-dp-msg" role="status">{message}</p> : null}

      {todos.length ? (
        <section className="tp-dp-todo" aria-label="Yapılacaklar">
          {todos.map((t) => {
            const product = products.find((p) => p.id === t.productId)!;
            return (
              <button type="button" key={t.key} className={`is-${t.kind}`} onClick={() => onSheet(t.kind === 'low' ? 'add' : 'fields', product)}>
                <span>{t.kind === 'low' ? <TriangleAlert size={20} aria-hidden="true" /> : <MapPin size={20} aria-hidden="true" />}</span>
                <div><b>{t.title}</b><small>{t.detail}</small></div>
                <em>{t.kind === 'low' ? 'Stok ekle' : 'Tarla seç'}</em>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            );
          })}
        </section>
      ) : null}

      {products.length ? (
        <section className="tp-dp-stock tp-peststore-stock-panel">
          <h2>Ürünlerim</h2>
          <div className="tp-dp-chips" role="group" aria-label="Ürünleri süz">
            {chips.map(([key, label]) => (
              <button type="button" key={key} aria-pressed={filter === key} className={filter === key ? 'is-on' : undefined} onClick={() => onFilter(key)}>{label}<i>{count[key]}</i></button>
            ))}
          </div>
          {products.length > 4 ? (
            <label className="tp-dp-search"><Search size={19} aria-hidden="true" /><input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Ürün ara" aria-label="Ürün ara" /></label>
          ) : null}

          {list.length ? list.map((p) => {
            const tone = depotTone(p);
            const kind = productKind(p);
            const percent = depotPercent(p);
            const linked = linkedFields(p, fields);
            return (
              <article key={p.id} className={`tp-dp-item is-${tone} is-${p.category} is-k-${kind}`}>
                <div className="tp-dp-item-top">
                  <span className="tp-dp-pic"><img src={depotImage(p)} alt="" draggable={false} loading="lazy" /><i aria-hidden="true"><u style={{ height: `${percent}%` }} /></i></span>
                  <div className="tp-dp-name">
                    <small>{KIND_LABEL[kind]}</small>
                    <b>{p.productName}</b>
                    {p.activeIngredients ? <em>{p.activeIngredients}</em> : null}
                  </div>
                  <div className="tp-dp-tools">
                    <button type="button" onClick={() => onEdit(p)} aria-label={`${p.productName} düzenle`}><Pencil size={17} aria-hidden="true" /></button>
                    <button type="button" onClick={() => onDelete(p)} aria-label={`${p.productName} sil`}><Trash2 size={17} aria-hidden="true" /></button>
                  </div>
                </div>
                <div className="tp-dp-level">
                  <strong>{depotAmount(p.remainingAmount)}<i> {p.unit}</i></strong>
                  <span>{depotAmount(p.totalAmount)} {p.unit} içinden</span>
                  <em>{TONE_LABEL[tone]}</em>
                </div>
                <div className="tp-dp-bar" role="img" aria-label={`Yüzde ${Math.round(percent)} dolu`}><i style={{ width: `${percent}%` }} /></div>
                <div className="tp-dp-fields">
                  {linked.map((f) => <button type="button" key={f.id} onClick={() => onField(f.id)}><MapPin size={14} aria-hidden="true" />{f.name}{f.crop ? ` · ${f.crop}` : ''}</button>)}
                  {fields.length ? <button type="button" className="is-pick" onClick={() => onSheet('fields', p)}>{linked.length ? 'Değiştir' : '+ Tarla seç'}</button> : null}
                </div>
                <div className="tp-dp-do">
                  <button type="button" className="is-use" disabled={tone === 'empty'} onClick={() => onSheet('use', p)}><Minus size={19} strokeWidth={2.6} aria-hidden="true" />Kullandım</button>
                  <button type="button" onClick={() => onSheet('add', p)}><Plus size={19} strokeWidth={2.6} aria-hidden="true" />Stok ekle</button>
                </div>
              </article>
            );
          }) : <p className="tp-dp-none"><Package size={22} aria-hidden="true" />{search ? 'Bu isimde ürün yok.' : filter === 'low' ? 'Azalan ürün yok, güzel.' : 'Bu türde ürün yok.'}</p>}
        </section>
      ) : null}
    </div>
  );
}
