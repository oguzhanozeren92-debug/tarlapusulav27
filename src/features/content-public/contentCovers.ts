// Haber ve makale kapakları. Otomatik bulunan görsel konuyla ilgisiz çıktığında burada elle seçilen fotoğraf gösterilir.
// Kaynak: Unsplash (ücretsiz lisans), uygulamanın kendi fotoğrafları ve rehberdeki kaynaklı görseller.
import enginar from '../../assets/haber/enginar.webp';
import silo from '../../assets/haber/silo.webp';
import liman from '../../assets/haber/liman.webp';
import inek from '../../assets/haber/inek.webp';
import patates from '../../assets/haber/patates.webp';
import pamuk from '../../assets/haber/pamuk.webp';
import pamuktarla from '../../assets/haber/pamuktarla.webp';
import nar from '../../assets/haber/nar.webp';
import elma from '../../assets/haber/elma.webp';
import elmabahce from '../../assets/haber/elmabahce.webp';
import misir from '../../assets/haber/misir.webp';
import misirtarla from '../../assets/haber/misirtarla.webp';
import pancar from '../../assets/haber/pancar.webp';
import cay from '../../assets/haber/cay.webp';
import incir from '../../assets/haber/incir.webp';
import uzum from '../../assets/haber/uzum.webp';
import tren from '../../assets/haber/tren.webp';
import kuraklik from '../../assets/haber/kuraklik.webp';
import badem from '../../assets/haber/badem.webp';
import kabayem from '../../assets/haber/kabayem.webp';
import drone from '../../assets/haber/drone.webp';
import parsel from '../../assets/haber/parsel.webp';
import telefon from '../../assets/haber/telefon.webp';
import portakal from '../../assets/haber/portakal.webp';
import kizilcik from '../../assets/haber/kizilcik.webp';
import findik from '../../assets/rehber/findik.webp';
import cuval from '../../assets/rehber/ic/cuval.webp';
import bugday from '../../assets/rehber/ic/bugday.webp';
import hasat from '../../assets/rehber/hasat.webp';
import kiraz from '../../assets/rehber/kiraz.webp';
import domates from '../../assets/rehber/domates.webp';
import sera from '../../assets/rehber/sera.webp';
import sulama from '../../assets/rehber/sulama.webp';
import gubre from '../../assets/rehber/gubre.webp';
import soya from '../../assets/rehber/ic/soya.webp';
import yaprakbiti from '../../assets/rehber/ic/yaprakbiti.webp';
import toprakel from '../../assets/rehber/ic/toprakel.webp';
import avuctoprak from '../../assets/rehber/ic/avuctoprak.webp';
import toprak from '../../assets/ozet/toprak.webp';

export const CONTENT_COVERS = {
  enginar, silo, liman, inek, patates, pamuk, pamuktarla, nar, elma, elmabahce, misir, misirtarla, pancar, cay, incir, uzum, tren, kuraklik, badem, kabayem, drone, parsel, telefon, portakal, kizilcik,
  findik, cuval, bugday, hasat, kiraz, domates, sera, sulama, gubre, soya, yaprakbiti, toprakel, avuctoprak, toprak,
};
export type ContentCover = keyof typeof CONTENT_COVERS;
