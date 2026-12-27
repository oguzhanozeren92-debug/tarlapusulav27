// Azot sonucunun ekran modeli: etiketler, tablo, kısa uyarılar; uzun açıklama kapalı bölümde kalır.
export type NitrogenTable = { unit: string; columns: string[]; rows: Array<{ label: string; values: string[]; main?: boolean }> };
export type NitrogenView = {
  chips: string[];
  message: string | null;
  table: NitrogenTable | null;
  tips: string[];
  details: string[];
  source: string | null;
};

const kg = (v: number) => Math.round(v).toLocaleString('tr-TR');
const total = (v: number) => kg(v >= 100 ? Math.round(v / 10) * 10 : v);

export function doseTable(doses: Array<{ name: string; n: number }>, area: number | null): NitrogenTable {
  return {
    unit: 'kg/dekar, yıllık toplam', columns: doses.map((d) => d.name),
    rows: [
      { label: 'Saf azot', values: doses.map((d) => kg(d.n)), main: true },
      { label: 'Üre olarak', values: doses.map((d) => kg(d.n / 0.46)) },
      { label: 'ya da A. sülfat', values: doses.map((d) => kg(d.n / 0.21)) },
      ...(area ? [{ label: 'Tüm tarlaya üre', values: doses.map((d) => `${total((d.n / 0.46) * area)} kg`) }] : []),
    ],
  };
}
