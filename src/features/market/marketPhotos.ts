// Piyasa kutularının ürün fotoğrafları (Unsplash, ücretsiz lisans; ortak olanlar haber ve rehberden).
import type { PhotoKey } from './marketView';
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
import zeytinyagi from '../../assets/piyasa/zeytinyagi.webp';
import et from '../../assets/piyasa/et.webp';
import koyun from '../../assets/piyasa/koyun.webp';
import mazot from '../../assets/piyasa/mazot.webp';
import misir from '../../assets/haber/misir.webp';
import badem from '../../assets/haber/badem.webp';
import incir from '../../assets/haber/incir.webp';
import uzum from '../../assets/haber/uzum.webp';
import inek from '../../assets/haber/inek.webp';
import pamuk from '../../assets/haber/pamuk.webp';
import patates from '../../assets/haber/patates.webp';
import kabayem from '../../assets/haber/kabayem.webp';
import findik from '../../assets/rehber/findik.webp';
import hasat from '../../assets/rehber/hasat.webp';
import bugday from '../../assets/rehber/ic/bugday.webp';
import cuval from '../../assets/rehber/ic/cuval.webp';
import gubre from '../../assets/ozet/gubre.webp';

export const MARKET_PHOTOS: Record<PhotoKey | 'mazot' | 'gubre', string> = {
  arpa, yulaf, celtik, aycicek, nohut, mercimek, fasulye, fistik, ceviz, zeytin, zeytinyagi, et, koyun, mazot, misir, badem, incir, uzum, inek, pamuk, patates, kabayem, findik, hasat, bugday, cuval, gubre,
};
