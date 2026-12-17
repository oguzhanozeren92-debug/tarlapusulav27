/**
 * Mağaza puanı ne zaman istenir? Saf karar mantığı (cihazdan bağımsız, testli).
 *
 * Apple ve Google kullanıcının puan verip vermediğini uygulamaya BİLDİRMEZ.
 * Bu yüzden kullanıcı başına bir kez isteriz; daha önce puan verene pencereyi
 * göstermeyip göstermemek mağazanın kararıdır.
 */
export type StoreReviewState = { days: string[]; askedAt: number };

export const REVIEW_MIN_DAYS = 3;
export const REVIEW_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function parseStoreReviewState(raw: string | null): StoreReviewState {
  try {
    const value = raw ? JSON.parse(raw) : null;
    return {
      days: Array.isArray(value?.days)
        ? value.days.filter((day: unknown): day is string => typeof day === 'string')
        : [],
      askedAt: Math.max(0, Number(value?.askedAt) || 0),
    };
  } catch {
    return { days: [], askedAt: 0 };
  }
}

export function withUsageDay(state: StoreReviewState, day: string): StoreReviewState {
  if (state.days.includes(day) || state.days.length >= REVIEW_MIN_DAYS) return state;
  return { ...state, days: [...state.days, day] };
}

/** Tarlası olan ve uygulamayı tanımış kullanıcıya, yalnız bir kez. */
export function shouldAskStoreReview(input: {
  state: StoreReviewState;
  fieldCount: number;
  firstOpenAt: number;
  now: number;
}): boolean {
  if (input.state.askedAt > 0 || input.fieldCount < 1) return false;
  const knownSinceLong =
    input.firstOpenAt > 0 && input.now - input.firstOpenAt >= REVIEW_MIN_AGE_MS;
  return knownSinceLong || input.state.days.length >= REVIEW_MIN_DAYS;
}

/** Kullanıcının kendi bastığı "Puan ver" düğmesi doğrudan mağaza sayfasını açar. */
export function storeReviewUrl(platform: string): string | null {
  if (platform === 'ios') return 'https://apps.apple.com/app/id6819761937?action=write-review';
  if (platform === 'android') return 'https://play.google.com/store/apps/details?id=com.tarlapusula.app';
  return null;
}
