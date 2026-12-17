import { Capacitor } from '@capacitor/core';
import { InAppReview } from '@capacitor-community/in-app-review';
import { FIRST_OPEN_KEY } from '../monetization/adRuntime';
import {
  parseStoreReviewState,
  shouldAskStoreReview,
  storeReviewUrl,
  withUsageDay,
  type StoreReviewState,
} from './storeReview.core';

const STORAGE_KEY = 'tp_store_review_v1';

function read(): StoreReviewState {
  return parseStoreReviewState(window.localStorage.getItem(STORAGE_KEY));
}

function write(state: StoreReviewState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/**
 * Apple/Google'ın kendi puan penceresini bir kez ister. Kendi tasarımımız olan
 * bir puan ekranı bilerek yok: App Store 5.6.1 özel puan pencerelerini yasaklar.
 * true dönerse aynı geçişte reklam gösterilmemelidir.
 */
export function maybeAskStoreReview(fieldCount: number): boolean {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('InAppReview')) return false;
  try {
    const now = Date.now();
    const state = withUsageDay(read(), new Date(now).toDateString());
    const firstOpenAt = Number(window.localStorage.getItem(FIRST_OPEN_KEY)) || 0;
    if (!shouldAskStoreReview({ state, fieldCount, firstOpenAt, now })) {
      write(state);
      return false;
    }
    // Önce işaretle: depolama yazılamıyorsa her dönüşte tekrar sormayalım.
    write({ ...state, askedAt: now });
    void InAppReview.requestReview().catch((error) => {
      console.warn('[TarlaPusula] Mağaza puan penceresi açılamadı:', error);
      // İnternet yok vb.: hak yanmasın, başka bir gün yeniden denensin.
      try { write({ days: [], askedAt: 0 }); } catch { /* depolama kapalı */ }
    });
    return true;
  } catch {
    return false;
  }
}

export function canOpenStoreReview() {
  return storeReviewUrl(Capacitor.getPlatform()) !== null;
}

export function openStoreReview() {
  const url = storeReviewUrl(Capacitor.getPlatform());
  // Capacitor, uygulama dışı adresi App Store / Play Store uygulamasına devreder.
  if (url) window.location.assign(url);
}
