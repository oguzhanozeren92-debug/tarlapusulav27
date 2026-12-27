/** Kutu yazısı: " · " öncesi büyük sonuç, sonrası küçük açıklama. */
export function TileText({ text, sub }: { text: string; sub?: string | null }) {
  const [main, ...rest] = text.split(' · ');
  const extra = [...rest, sub].filter(Boolean).join(' · ');
  return <><strong>{main}</strong>{extra ? <small className="tp-tile-sub">{extra}</small> : null}</>;
}
