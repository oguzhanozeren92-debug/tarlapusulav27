import { useCallback, useEffect, useRef, useState } from 'react';
import type { SatelliteHealthResult } from '../../../lib/satelliteService';
import {
  clearSatelliteHistoryPreviewCache,
  fetchHistoricalSatellite,
  fetchHistoricalSatellitePreview,
  listFieldHistoryDates,
} from '../services/satelliteHistory';

/** İlk günler hemen istenir; kalanı şeritte görününce gelir. */
const PREVIEW_LIMIT = 6;
const PARALLEL = 3;

export function useSatelliteHistory(
  fieldId: string | undefined,
  geometry: unknown,
) {
  const [open, setOpen] = useState(false);
  const [dates, setDates] = useState<string[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<{
    fieldId: string;
    data: SatelliteHealthResult;
  } | null>(null);

  const [missing, setMissing] = useState<string[]>([]);
  const request = useRef(0);
  const activeField = useRef(fieldId);
  activeField.current = fieldId;
  const cache = useRef(new Map<string, SatelliteHealthResult>());
  const previewInflight = useRef(new Map<string, Promise<string>>());

  useEffect(() => {
    request.current += 1;
    setOpen(false);
    setSelection(null);
    setDates([]);
    setPreviews({});
    setMissing([]);
    setError(null);
    setLoading(false);
    setPreviewLoading(false);
    cache.current.clear();
    previewInflight.current.clear();
    clearSatelliteHistoryPreviewCache();

    return () => {
      request.current += 1;
    };
  }, [fieldId]);

  const ensurePreview = useCallback(
    async (date: string) => {
      if (!geometry || !date) return null;
      if (previews[date]) return previews[date];

      const full = cache.current.get(date);
      if (full?.ndviImage) {
        setPreviews((current) => ({
          ...current,
          [date]: full.ndviImage!,
        }));
        return full.ndviImage;
      }

      let pending = previewInflight.current.get(date);

      if (!pending) {
        pending = fetchHistoricalSatellitePreview(geometry, date, fieldId);
        previewInflight.current.set(date, pending);
        void pending.finally(() => {
          previewInflight.current.delete(date);
        });
      }

      try {
        const image = await pending;
        if (activeField.current !== fieldId) return null;
        setPreviews((current) => ({ ...current, [date]: image }));
        setMissing((current) => (current.includes(date) ? current.filter((d) => d !== date) : current));
        return image;
      } catch {
        if (activeField.current === fieldId) setMissing((current) => (current.includes(date) ? current : [...current, date]));
        return null;
      }
    },
    [fieldId, geometry, previews],
  );

  useEffect(() => {
    const handler = (event: Event) => {
      const date = String((event as CustomEvent)?.detail?.date ?? '');
      if (date && dates.includes(date)) {
        void ensurePreview(date);
      }
    };

    window.addEventListener('tp:satellite-history-preview-request', handler);
    return () => {
      window.removeEventListener('tp:satellite-history-preview-request', handler);
    };
  }, [dates, ensurePreview]);

  const warmPreviews = useCallback(
    async (items: string[], id: number) => {
      if (!geometry || !items.length) return;

      setPreviewLoading(true);
      try {
        const queue = items.slice(0, PREVIEW_LIMIT);
        await Promise.all(Array.from({ length: PARALLEL }, async () => {
          while (queue.length && id === request.current) await ensurePreview(queue.shift()!);
        }));
      } finally {
        if (id === request.current) {
          setPreviewLoading(false);
        }
      }
    },
    [ensurePreview, geometry],
  );

  const getHistoryData = useCallback(
    async (date: string) => {
      if (!fieldId || !geometry || !date) return null;

      const cached = cache.current.get(date);
      if (cached) return cached;

      const result = await fetchHistoricalSatellite(geometry, date);
      cache.current.set(date, result);

      if (result.ndviImage) {
        setPreviews((current) => ({
          ...current,
          [date]: result.ndviImage!,
        }));
      }

      return result;
    },
    [fieldId, geometry],
  );

  const show = useCallback(async () => {
    setOpen(true);
    setError(null);

    if (!fieldId || !geometry) {
      setError('Önce parsel sınırları olan bir tarla ekle.');
      return;
    }

    if (dates.length) {
      void warmPreviews(
        dates.filter((date) => !previews[date]),
        request.current,
      );
      return;
    }

    const id = ++request.current;
    setLoading(true);

    try {
      let warmed = false;
      const put = (part: string[]) => {
        if (id !== request.current) return false;
        setDates(part);
        setLoading(false);
        if (!warmed && part.length) { warmed = true; void warmPreviews(part, id); }
        return true;
      };
      put(await listFieldHistoryDates(fieldId, geometry, put));
    } catch (caught) {
      if (id === request.current) {
        setError(
          caught instanceof Error ? caught.message : 'Tarihler alınamadı.',
        );
      }
    } finally {
      if (id === request.current) {
        setLoading(false);
      }
    }
  }, [dates, fieldId, geometry, previews, warmPreviews]);

  const select = useCallback(
    async (date: string | null) => {
      if (!date) {
        request.current += 1;
        setSelection(null);
        setLoading(false);
        setPreviewLoading(false);
        setOpen(false);
        return;
      }

      if (!fieldId || !geometry) return;

      const id = ++request.current;
      setError(null);
      setLoading(true);

      try {
        const result = await getHistoryData(date);
        if (id !== request.current || !result) return;

        setSelection({ fieldId, data: result });
        setOpen(false);
      } catch (caught) {
        if (id === request.current) {
          setError(
            caught instanceof Error ? caught.message : 'Görüntü alınamadı.',
          );
        }
      } finally {
        if (id === request.current) {
          setLoading(false);
        }
      }
    },
    [fieldId, geometry, getHistoryData],
  );

  const close = useCallback(() => {
    request.current += 1;
    setOpen(false);
    setLoading(false);
    setPreviewLoading(false);
  }, []);

  return {
    open,
    dates,
    previews,
    missing,
    loading,
    previewLoading,
    error,
    show,
    select,
    close,
    ensurePreview,
    getHistoryData,
    data:
      selection?.fieldId === fieldId
        ? selection?.data ?? null
        : null,
  };
}
