// Ürün adına göre küçük fotoğraf; tanınmayan üründe genel ekim fotoğrafı.
import badem from '../../assets/haber/badem.webp';
import uzum from '../../assets/haber/uzum.webp';
import misir from '../../assets/haber/misir.webp';
import patates from '../../assets/haber/patates.webp';
import pamuk from '../../assets/haber/pamuk.webp';
import nar from '../../assets/haber/nar.webp';
import incir from '../../assets/haber/incir.webp';
import pancar from '../../assets/haber/pancar.webp';
import bugday from '../../assets/rehber/ic/bugday.webp';
import domates from '../../assets/rehber/domates.webp';
import elma from '../../assets/rehber/elma.webp';
import kiraz from '../../assets/rehber/kiraz.webp';
import findik from '../../assets/rehber/findik.webp';
import turuncgil from '../../assets/rehber/turuncgil.webp';
import arpa from '../../assets/piyasa/arpa.webp';
import yulaf from '../../assets/piyasa/yulaf.webp';
import celtik from '../../assets/piyasa/celtik.webp';
import aycicek from '../../assets/piyasa/aycicek.webp';
import nohut from '../../assets/piyasa/nohut.webp';
import mercimek from '../../assets/piyasa/mercimek.webp';
import fasulye from '../../assets/piyasa/fasulye.webp';
import fistik from '../../assets/piyasa/fistik.webp';
import ceviz from '../../assets/piyasa/ceviz.webp';
import zeytin from '../../assets/piyasa/zeytin.webp';
import kayisi from '../../assets/rehber/kayisi.webp';
import ekim from '../../assets/ozet/ekim.webp';

const PHOTOS: Array<[RegExp, string]> = [
  [/badem/, badem], [/üzüm|bağ/, uzum], [/mısır/, misir], [/patates/, patates], [/pamuk/, pamuk], [/^nar\b/, nar], [/incir/, incir],
  [/pancar/, pancar], [/buğday/, bugday], [/domates/, domates], [/elma/, elma], [/kiraz|vişne/, kiraz], [/fındık/, findik],
  [/limon|portakal|mandalina|greyfurt|turunçgil/, turuncgil], [/arpa/, arpa], [/yulaf/, yulaf], [/çeltik|pirinç/, celtik],
  [/ayçiçe/, aycicek], [/nohut/, nohut], [/mercimek/, mercimek], [/fasulye/, fasulye], [/fıstı/, fistik], [/ceviz/, ceviz],
  [/zeytin/, zeytin], [/kayısı/, kayisi],
];

export function cropPhoto(crop?: string | null) {
  const name = String(crop ?? '').trim().toLocaleLowerCase('tr-TR');
  return PHOTOS.find(([pattern]) => pattern.test(name))?.[1] ?? ekim;
}
