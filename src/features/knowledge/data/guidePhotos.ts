// Bilgi kartlarının içindeki fotoğraflar. Kaynağı yazılmayanlar Unsplash (ücretsiz lisans) ya da uygulamanın kendi görselidir.
import { PEST_IMAGES } from '../../pest-calendar/data/pestImages';
import ari from '../../../assets/rehber/ic/ari.webp';
import arici from '../../../assets/rehber/ic/arici.webp';
import avuctoprak from '../../../assets/rehber/ic/avuctoprak.webp';
import beyazsinek from '../../../assets/rehber/ic/beyazsinek.webp';
import bugday from '../../../assets/rehber/ic/bugday.webp';
import cuval from '../../../assets/rehber/ic/cuval.webp';
import damla from '../../../assets/rehber/ic/damla.webp';
import domatesfide from '../../../assets/rehber/ic/domatesfide.webp';
import fide from '../../../assets/rehber/ic/fide.webp';
import iz from '../../../assets/rehber/ic/iz.webp';
import kiragi from '../../../assets/rehber/ic/kiragi.webp';
import kirazkurdu from '../../../assets/rehber/ic/kirazkurdu.webp';
import kirazsinegi from '../../../assets/rehber/ic/kirazsinegi.webp';
import kovan from '../../../assets/rehber/ic/kovan.webp';
import petek from '../../../assets/rehber/ic/petek.webp';
import seradomates from '../../../assets/rehber/ic/seradomates.webp';
import soya from '../../../assets/rehber/ic/soya.webp';
import soyakuru from '../../../assets/rehber/ic/soyakuru.webp';
import tekerlek from '../../../assets/rehber/ic/tekerlek.webp';
import tirtil from '../../../assets/rehber/ic/tirtil.webp';
import toprakel from '../../../assets/rehber/ic/toprakel.webp';
import ugur from '../../../assets/rehber/ic/ugur.webp';
import yagmurlama from '../../../assets/rehber/ic/yagmurlama.webp';
import yaniklikmeyve from '../../../assets/rehber/ic/yaniklikmeyve.webp';
import yaniklikyaprak from '../../../assets/rehber/ic/yaniklikyaprak.webp';
import yaprakbiti from '../../../assets/rehber/ic/yaprakbiti.webp';
import zuruf from '../../../assets/rehber/ic/zuruf.webp';
import adim3 from '../../../assets/soil/sample-step-3.webp';
import adim4 from '../../../assets/soil/sample-step-4.webp';

export type GuidePhoto = { src: string; credit?: string; page?: string };
const pest = (name: string): GuidePhoto => { const p = PEST_IMAGES[name]; return { src: `/pest-images/${p.file}`, credit: `${p.artist} · ${p.license}`, page: p.page }; };
export const GUIDE_PHOTOS = {
  ari: { src: ari, credit: 'USDA · Kamu malı', page: 'https://commons.wikimedia.org/wiki/File:20140225-OC-DK-0002_(12813166013).jpg' },
  arici: { src: arici, credit: 'jeans_Photos · CC BY', page: 'https://www.flickr.com/photos/63479603@N00/4319035858' },
  avuctoprak: { src: avuctoprak },
  beyazsinek: { src: beyazsinek, credit: 'Wee Hong · CC BY-SA', page: 'https://commons.wikimedia.org/wiki/File:Bemisia_tabaci_under_leaf_of_eggplant.jpg' },
  bugday: { src: bugday },
  cuval: { src: cuval },
  damla: { src: damla },
  domatesfide: { src: domatesfide },
  fide: { src: fide },
  iz: { src: iz },
  kiragi: { src: kiragi },
  kirazkurdu: { src: kirazkurdu, credit: 'Genet · CC BY-SA', page: 'https://commons.wikimedia.org/wiki/File:Kirschfruchtfliege_-_Rhagoletis_cerasi_-_Larven.JPG' },
  kirazsinegi: { src: kirazsinegi, credit: 'Arbi1977 · CC0', page: 'https://commons.wikimedia.org/wiki/File:Kirschfruchtfliege_(Rhagoletis_cerasi).png' },
  kovan: { src: kovan },
  petek: { src: petek },
  seradomates: { src: seradomates },
  soya: { src: soya },
  soyakuru: { src: soyakuru },
  tekerlek: { src: tekerlek },
  tirtil: { src: tirtil },
  toprakel: { src: toprakel },
  ugur: { src: ugur },
  yagmurlama: { src: yagmurlama },
  yaniklikmeyve: { src: yaniklikmeyve, credit: 'Michal Maňas · CC BY', page: 'https://commons.wikimedia.org/wiki/File:Alternaria_solani_on_Solanum_lycopersicum.jpg' },
  yaniklikyaprak: { src: yaniklikyaprak, credit: 'Dwight Sipler · CC BY', page: 'https://commons.wikimedia.org/wiki/File:Early_blight_on_tomato_leaves_(7871930010).jpg' },
  yaprakbiti: { src: yaprakbiti },
  zuruf: { src: zuruf },
  adim3: { src: adim3 }, adim4: { src: adim4 },
  geclekesi: pest('Phytophthora infestans'),
  domatesguvesi: pest('Tuta absoluta'),
  trips: pest('Thrips tabaci'),
  ickurdu: pest('Cydia pomonella'),
  kirmizikabuklu: pest('Aonidiella aurantii'),
  yaprakbuken: pest('Archips rosanus'),
} satisfies Record<string, GuidePhoto>;
export type PhotoName = keyof typeof GUIDE_PHOTOS;
