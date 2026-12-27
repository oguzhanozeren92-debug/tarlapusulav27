// Özet kutularının konu fotoğrafı. Kaynaklar: uygulamanın kendi tanıtım fotoğrafları ve Unsplash (ücretsiz lisans);
// Unsplash kimlikleri: bitki 1767457108672, gubre 1710223221719, uyari 1574780986957, verim 1635174815612, ekim 1563760836797, yabanciot 1599811720507.
import bitki from '../../assets/ozet/bitki.webp';
import ilaclama from '../../assets/ozet/ilaclama.webp';
import sulama from '../../assets/ozet/sulama.webp';
import gubre from '../../assets/ozet/gubre.webp';
import don from '../../assets/ozet/don.webp';
import uyari from '../../assets/ozet/uyari.webp';
import yabanciot from '../../assets/ozet/yabanciot.webp';
import giris from '../../assets/ozet/giris.webp';
import uzaydan from '../../assets/ozet/uzaydan.webp';
import verim from '../../assets/ozet/verim.webp';
import toprak from '../../assets/ozet/toprak.webp';
import veri from '../../assets/ozet/veri.webp';
import ekim from '../../assets/ozet/ekim.webp';

const ART = { bitki, ilaclama, sulama, gubre, don, uyari, yabanciot, giris, uzaydan, verim, toprak, veri, ekim };
export function TileArt({ name }: { name: keyof typeof ART }) {
  return <img className="tp-tile-art" src={ART[name]} alt="" draggable={false} decoding="async" />;
}
