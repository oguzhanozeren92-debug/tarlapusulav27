// Depom ekranının hesapları: doluluk, uyarılar, kullanım ve stok ekleme. Miktar önermez; yalnız çiftçinin girdiğini işler.
export type DepotProduct = {
  id: string; productName: string; category: 'ilac' | 'gubre'; activeIngredients: string | null;
  totalAmount: number; remainingAmount: number; unit: string; fieldIds: string[];
};
export type DepotTone = 'ok' | 'low' | 'critical' | 'empty';
export type DepotFilter = 'all' | 'ilac' | 'gubre' | 'low';
export type DepotTodo = { key: string; kind: 'low' | 'field'; productId: string; title: string; detail: string };

const round = (n: number) => Math.round(n * 1000) / 1000;
export const depotAmount = (n: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(round(n));

export function depotPercent(p: Pick<DepotProduct, 'totalAmount' | 'remainingAmount'>): number {
  if (!Number.isFinite(p.totalAmount) || p.totalAmount <= 0 || !Number.isFinite(p.remainingAmount)) return 0;
  return Math.max(0, Math.min(100, (p.remainingAmount / p.totalAmount) * 100));
}

export function depotTone(p: Pick<DepotProduct, 'totalAmount' | 'remainingAmount'>): DepotTone {
  if (!(p.remainingAmount > 0)) return 'empty';
  const percent = depotPercent(p);
  return percent <= 10 ? 'critical' : percent <= 25 ? 'low' : 'ok';
}
export const TONE_LABEL: Record<DepotTone, string> = { ok: 'Yeterli', low: 'Azalıyor', critical: 'Bitmek üzere', empty: 'Bitti' };
const isLow = (p: DepotProduct) => depotTone(p) !== 'ok';

/** Silinmiş tarlalara kalan bağlantılar sayılmaz. */
export function linkedFields<F extends { id: string }>(p: DepotProduct, fields: F[]): F[] {
  return fields.filter((f) => p.fieldIds.includes(f.id));
}

const fold = (v: string) => v.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');

/** Azalan ürün üstte; eşitlikte ada göre. */
export function depotList<P extends DepotProduct>(products: P[], filter: DepotFilter, search: string): P[] {
  const q = fold(search.trim());
  return products
    .filter((p) => (filter === 'all' || (filter === 'low' ? isLow(p) : p.category === filter)) && (!q || fold(`${p.productName} ${p.activeIngredients ?? ''}`).includes(q)))
    .sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || (isLow(a) ? depotPercent(a) - depotPercent(b) : 0) || a.productName.localeCompare(b.productName, 'tr'));
}

export function depotTodos(products: DepotProduct[], fields: Array<{ id: string }>): DepotTodo[] {
  const low = products.filter(isLow).sort((a, b) => depotPercent(a) - depotPercent(b)).map((p): DepotTodo => ({
    key: `low-${p.id}`, kind: 'low', productId: p.id,
    title: p.remainingAmount > 0 ? `${p.productName} azalıyor` : `${p.productName} bitti`,
    detail: p.remainingAmount > 0 ? `${depotAmount(p.remainingAmount)} ${p.unit} kaldı` : 'Aldıysan stoğa ekle',
  }));
  const unlinked = !fields.length ? [] : products.filter((p) => !linkedFields(p, fields).length).map((p): DepotTodo => ({
    key: `field-${p.id}`, kind: 'field', productId: p.id, title: `${p.productName} hangi tarla için?`, detail: 'Tarla seçilmemiş',
  }));
  return [...low, ...unlinked].slice(0, 3);
}

export function parseAmount(value: string): number | null {
  const s = value.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = round(Number(s));
  return n > 0 ? n : null;
}

/** Kullanılan miktar kalandan büyük olamaz. */
export function afterUse(p: DepotProduct, amount: number | null): number | null {
  if (amount === null || amount <= 0 || amount > round(p.remainingAmount)) return null;
  return round(p.remainingAmount - amount);
}
/** Eklenen stok toplamı aşarsa ambalaj toplamı da büyür; doluluk %100'ü geçmez. */
export function afterAdd(p: DepotProduct, amount: number | null): { remainingAmount: number; totalAmount: number } | null {
  if (amount === null || amount <= 0) return null;
  const remainingAmount = round(Math.max(0, p.remainingAmount) + amount);
  return { remainingAmount, totalAmount: round(Math.max(p.totalAmount, remainingAmount)) };
}
