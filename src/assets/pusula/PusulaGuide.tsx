import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties } from 'react';
import { addQuickCalendarReminder, calendarDateAfterDays } from '../../features/calendar/services/quickCalendar.service';
import { createFieldOperation } from '../../features/field-operations/services/fieldOperation.service';

import { CalendarPlus, ChevronDown, ChevronRight, CircleCheck, Info, OctagonAlert, ThumbsDown, ThumbsUp, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { pusulaCardView, type PusulaTone } from '../../features/pusula/services/pusulaCardView';
import './PusulaGuide.css';
import './PusulaCard.css';

const TONE: Record<PusulaTone, { label: string; icon: LucideIcon }> = {
  danger: { label: 'Önemli', icon: OctagonAlert },
  warning: { label: 'Dikkat', icon: TriangleAlert },
  ok: { label: 'Yolunda', icon: CircleCheck },
  info: { label: 'Bilgi', icon: Info },
};

const BODY_SRC =
  'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-body.webp';

const NEEDLE_SRC =
  'https://xwyfidtktauxivsosmex.supabase.co/storage/v1/object/public/pusula/compass-needle-centered.webp';


export type PusulaInsight = {
  id: string;
  gozlem: string;
  yonlendirme?: string;
  /** Kartın rengi; verilmezse metindeki işaretlerden bulunur. */
  tone?: PusulaTone;
  guven_skoru?: 'Yüksek' | 'Orta' | 'Düşük';
  puan_odulu?: number;
  /** All fields optional for backward compatibility with existing messages. */
  fieldName?: string;
  observationDate?: string;
  sources?: string[];
  openAction?: { label: string; screen: string; contentId?: string };
  followUpAction?: { fieldId: string; operationId: string; operationLabel: string };
  calendarAction?: {
    fieldId: string;
    title: string;
    reminderType?: string;
    notes?: string;
  };
};

export type PusulaFeedbackReason =
  | 'yanlis'
  | 'faydasiz'
  | 'cok_genel'
  | 'diger';

export type PusulaFeedbackValue = {
  insightId: string;
  liked: boolean;
  reason: PusulaFeedbackReason | null;
  createdAt: string;
};

const FEEDBACK_STORAGE_PREFIX = 'tp_pusula_feedback_v1:';

const feedbackReasonOptions: Array<{
  value: PusulaFeedbackReason;
  label: string;
}> = [
  { value: 'yanlis', label: 'Yanlış' },
  { value: 'faydasiz', label: 'Faydasız' },
  { value: 'cok_genel', label: 'Çok genel' },
  { value: 'diger', label: 'Diğer' },
];

function feedbackStorageKey(insightId: string) {
  return `${FEEDBACK_STORAGE_PREFIX}${encodeURIComponent(insightId)}`;
}

function readStoredFeedback(insightId: string): PusulaFeedbackValue | null {
  if (typeof window === 'undefined' || !insightId) return null;

  try {
    const raw = window.localStorage.getItem(feedbackStorageKey(insightId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PusulaFeedbackValue>;
    if (typeof parsed.liked !== 'boolean') return null;

    return {
      insightId,
      liked: parsed.liked,
      reason: parsed.reason ?? null,
      createdAt: parsed.createdAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function storeFeedback(value: PusulaFeedbackValue) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(
      feedbackStorageKey(value.insightId),
      JSON.stringify(value),
    );
  } catch {
    // localStorage kapalı olsa da geri bildirim arayüzü çalışmaya devam eder.
  }
}

type Phase =
  | 'idle'
  | 'wake'
  | 'accelerate'
  | 'seek'
  | 'lock'
  | 'talk'
  | 'hold'
  | 'back'
  | 'replay';

type PusulaGuideProps = {
  logoSrc?: string;
  insight?: PusulaInsight | null;
  anchorSelector?: string;
  hasUnread?: boolean;
  onLogoClick?: () => void;
  onFeedback?: (feedback: PusulaFeedbackValue) => void | Promise<void>;
  onOpenAction?: (screen: string, contentId?: string) => void;
};

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export default function PusulaGuide({
  insight = null,
  anchorSelector = '.tp-homev3-brand',
  hasUnread = false,
  onLogoClick,
  onFeedback,
  onOpenAction,
}: PusulaGuideProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [panelVisible, setPanelVisible] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [lastInsight, setLastInsight] = useState<PusulaInsight | null>(null);
  const [feedback, setFeedback] = useState<PusulaFeedbackValue | null>(null);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [showDislikeReasons, setShowDislikeReasons] = useState(false);
  const [calendarDate, setCalendarDate] = useState(() => calendarDateAfterDays(0));
  const [calendarSaving, setCalendarSaving] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState<string | null>(null);
  const [followUpSaving, setFollowUpSaving] = useState(false);
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpMessage, setFollowUpMessage] = useState<string | null>(null);

  const [anchor, setAnchor] = useState({
    x: typeof window === 'undefined' ? 0 : window.innerWidth / 2,
    y: 30,
    size: 58,
  });

  const runRef = useRef(0);
  const lastPlayedIdRef = useRef<string | null>(null);
  const keepOpenRef = useRef(false);
  const guideRootRef = useRef<HTMLDivElement | null>(null);
  const userRequestedPlayRef = useRef(false);

  const activeInsight = insight ?? lastInsight;

  const card = useMemo(() => (activeInsight ? pusulaCardView(activeInsight) : null), [activeInsight]);

  useEffect(() => {
    const activeId = activeInsight?.id;

    setFeedback(activeId ? readStoredFeedback(activeId) : null);
    setShowDislikeReasons(false);
    setCalendarDate(calendarDateAfterDays(0));
    setCalendarMessage(null);
    setFollowUpAnswer(null);
    setFollowUpNote('');
    setFollowUpMessage(null);
    keepOpenRef.current = false;
  }, [activeInsight?.id]);

  const saveCalendarAction = async () => {
    const suggestion = activeInsight?.calendarAction;
    if (!suggestion?.fieldId || calendarSaving) return;
    keepOpenRef.current = true;
    setCalendarSaving(true);
    setCalendarMessage(null);
    try {
      const result = await addQuickCalendarReminder({
        fieldId: suggestion.fieldId,
        title: suggestion.title,
        reminderType: suggestion.reminderType || 'Kontrol',
        reminderDate: calendarDate,
        notes: suggestion.notes || activeInsight?.yonlendirme || '',
      });
      setCalendarMessage(result.created
        ? 'Takvime eklendi. Tarih ve hatırlatmayı Takvim’den değiştirebilirsin.'
        : 'Bu plan zaten takviminde kayıtlı.');
    } catch (error) {
      setCalendarMessage(error instanceof Error ? error.message : 'Takvim kaydı oluşturulamadı.');
    } finally {
      setCalendarSaving(false);
    }
  };

  const saveFollowUp = async (answer: string) => {
    const action = activeInsight?.followUpAction;
    if (!action?.fieldId || !action.operationId || followUpSaving || followUpAnswer) return;
    keepOpenRef.current = true;
    setFollowUpSaving(true);
    setFollowUpMessage(null);
    const choices: Record<string, string> = {
      improved: 'İyileşme gördüm',
      unchanged: 'Belirgin değişiklik yok',
      worsened: 'Durum kötüleşti',
      uncertain: 'Henüz emin değilim',
    };
    try {
      const text = choices[answer];
      if (!text) throw new Error('Lütfen bir gözlem seç.');
      await createFieldOperation({
        fieldId: action.fieldId,
        type: 'Saha Kontrolü',
        date: calendarDateAfterDays(0),
        notes: [
          'Pusula işlem takibi',
          'İşlem: ' + action.operationLabel,
          'Kaynak işlem: ' + action.operationId,
          'Gözlem: ' + text,
          followUpNote.trim().slice(0, 450),
        ].filter(Boolean).join(' | '),
      });
      setFollowUpAnswer(answer);
      setFollowUpMessage('Gözlemin Tarla Defteri’ne kaydedildi. Sonraki analizlerde bunu dikkate alacağım.');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tp:pusula-followup-saved', {
          detail: { fieldId: action.fieldId, operationId: action.operationId, answer },
        }));
      }
    } catch (error) {
      setFollowUpMessage(error instanceof Error ? error.message : 'Gözlem kaydedilemedi.');
    } finally {
      setFollowUpSaving(false);
    }
  };

  const submitFeedback = async (
    liked: boolean,
    reason: PusulaFeedbackReason | null = null,
  ) => {
    if (!activeInsight?.id) return;

    // Beğenmedim seçildiğinde neden seçenekleri açık kalabilir; diğer
    // cevaplarda Pusula eski yerine dönebilmelidir.
    keepOpenRef.current = !liked && reason === null;

    const value: PusulaFeedbackValue = {
      insightId: activeInsight.id,
      liked,
      reason: liked ? null : reason,
      createdAt: new Date().toISOString(),
    };

    setFeedback(value);
    storeFeedback(value);

    // Uygulama isterse bu olayı dinleyip Supabase/Edge Function'a kaydedebilir.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<PusulaFeedbackValue>('tp:pusula-feedback', {
          detail: value,
        }),
      );
    }

    if (!onFeedback) return;

    setFeedbackSaving(true);

    try {
      await onFeedback(value);
    } catch (error) {
      console.info('Pusula feedback callback failed:', error);
    } finally {
      setFeedbackSaving(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const body = new Image();
    const needle = new Image();

    let bodyReady = false;
    let needleReady = false;

    const check = () => {
      if (mounted && bodyReady && needleReady) {
        setAssetsReady(true);
      }
    };

    body.onload = () => {
      bodyReady = true;
      check();
    };

    needle.onload = () => {
      needleReady = true;
      check();
    };

    body.src = BODY_SRC;
    needle.src = NEEDLE_SRC;

    if (body.complete) bodyReady = true;
    if (needle.complete) needleReady = true;

    check();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const updateAnchor = () => {
      // Once the logo starts moving, keep the starting point frozen.
      // iOS WebView can emit scroll/resize noise while fixed headers settle;
      // recalculating here made the animated copy appear to drift sideways.
      if (phase !== 'idle' && phase !== 'back') return;

      const target = document.querySelector(anchorSelector) as HTMLElement | null;
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const isCenteredHeaderAnchor =
        anchorSelector === '.tp-global-pusula-anchor' ||
        anchorSelector === '.tp-brand-pusula-anchor';

      const viewportWidth =
        document.documentElement.clientWidth || window.innerWidth;

      setAnchor({
        x: isCenteredHeaderAnchor
          ? viewportWidth / 2
          : rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        size: Math.max(1, Math.max(rect.width, rect.height) || 50),
      });
    };

    updateAnchor();

    window.addEventListener('resize', updateAnchor);
    window.addEventListener('scroll', updateAnchor, true);

    const target = document.querySelector(anchorSelector) as HTMLElement | null;
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateAnchor)
        : null;

    if (target && observer) {
      observer.observe(target);
    }

    return () => {
      window.removeEventListener('resize', updateAnchor);
      window.removeEventListener('scroll', updateAnchor, true);
      observer?.disconnect();
    };
  }, [anchorSelector, phase]);

  useEffect(() => {
    const target = document.querySelector(anchorSelector) as HTMLElement | null;
    if (!target) return;

    // Idle state uses the REAL header logo. The Guide copy becomes visible
    // only while it is actually descending/talking. This removes the old
    // "two competing logos" problem on native iPhone.
    if (phase === 'idle') return;

    const previousOpacity = target.style.opacity;
    target.style.opacity = '0';

    return () => {
      target.style.opacity = previousOpacity;
    };
  }, [anchorSelector, phase]);

  const returnToHeader = async (token: number) => {
    setPanelVisible(false);
    setPhase('back');

    await wait(480);

    if (token !== runRef.current) return;

    setPhase('idle');
  };

  const playInsight = async (data: PusulaInsight) => {
    if (!assetsReady) return;

    const token = ++runRef.current;

    keepOpenRef.current = false;
    setLastInsight(data);
    setPanelVisible(false);
    setShowDislikeReasons(false);

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });

    setPhase('wake');
    await wait(220);

    if (token !== runRef.current) return;

    setPhase('accelerate');
    await wait(560);

    if (token !== runRef.current) return;

    setPhase('seek');
    await wait(180);

    if (token !== runRef.current) return;

    setPhase('lock');
    await wait(360);

    if (token !== runRef.current) return;

    setPanelVisible(true);
    setPhase('talk');

    await wait(700);

    if (token !== runRef.current) return;

    setPhase('hold');
    // Kart kullanıcı kapatana kadar açık kalır.
  };

  useEffect(() => {
    if (!insight?.id) return;
    if (!assetsReady) return;

    // Yeni mesaj gelmesi yalnızca üstte sinyal/ışıltı üretir.
    // Pusula ancak kullanıcı logoya dokunduysa aşağı inip konuşur.
    if (!userRequestedPlayRef.current) return;
    userRequestedPlayRef.current = false;

    if (lastPlayedIdRef.current === insight.id) {
      void replayLastMessage();
      return;
    }

    lastPlayedIdRef.current = insight.id;
    void playInsight(insight);
  }, [insight?.id, assetsReady]);

  const replayLastMessage = async () => {
    if (!assetsReady || phase !== 'idle' || !lastInsight) return;

    const token = ++runRef.current;

    setPanelVisible(true);
    setPhase('replay');

    await wait(700);

    if (token !== runRef.current) return;

    setPhase('hold');
  };

  const closeMessage = () => {
    const token = ++runRef.current;
    keepOpenRef.current = false;
    setShowDislikeReasons(false);
    void returnToHeader(token);
  };

  // Pusula aşağıdayken kullanıcı mesajın dışındaki herhangi bir yere
  // dokunursa konuşmayı kapat ve logoyu eski header konumuna geri getir.
  // Logo ve mesaj panelinin kendi tıklamaları bu davranıştan etkilenmez.
  useEffect(() => {
    if (phase === 'idle' || phase === 'back') return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && guideRootRef.current?.contains(target)) return;
      closeMessage();
    };

    document.addEventListener('pointerdown', handleOutsidePointer, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer, true);
    };
  }, [phase]);

  const largeSize =
    typeof window !== 'undefined' && window.innerWidth <= 600 ? 92 : 112;
  const scale = largeSize / Math.max(anchor.size, 1);
  const dropDistance =
    typeof window !== 'undefined' && window.innerWidth <= 600 ? 66 : 84;

  const style = {
    '--pg-x': `${anchor.x}px`,
    '--pg-y': `${anchor.y}px`,
    '--pg-small': `${anchor.size}px`,
    '--pg-scale': String(scale),
    '--pg-drop': `${dropDistance}px`,
    '--pg-panel-y': `${anchor.y + dropDistance + largeSize / 2 - 24}px`,
  } as CSSProperties;

  const ToneIcon = TONE[card?.tone ?? 'info'].icon;

  return (
    <div
      ref={guideRootRef}
      className={`pusula-guide pusula-guide--${phase}${hasUnread ? ' pusula-guide--has-unread' : ''}`}
      style={style}
    >
      <button
        type="button"
        className="pusula-guide__logo"
        onClick={() => {
          if (phase !== 'idle') return;

          userRequestedPlayRef.current = true;

          if (onLogoClick) {
            onLogoClick();
            return;
          }

          if (insight?.id) {
            if (lastPlayedIdRef.current === insight.id) {
              userRequestedPlayRef.current = false;
              void replayLastMessage();
            } else {
              userRequestedPlayRef.current = false;
              lastPlayedIdRef.current = insight.id;
              void playInsight(insight);
            }
            return;
          }

          userRequestedPlayRef.current = false;
          void replayLastMessage();
        }}
        aria-label={
          lastInsight
            ? "Pusula'nın son mesajını tekrar göster"
            : 'Pusula'
        }
      >
        <span className="pusula-guide__halo" aria-hidden="true" />

        <span className="pusula-guide__stage">
          <img
            className="pusula-guide__body"
            src={BODY_SRC}
            alt=""
            draggable={false}
          />

          <span className="pusula-guide__needle-layer" aria-hidden="true">
            <img
              className="pusula-guide__needle"
              src={NEEDLE_SRC}
              alt=""
              draggable={false}
            />
          </span>
        </span>
      </button>

      {panelVisible && <button type="button" className="tp-pc-scrim" aria-label="Pusula kartını kapat" tabIndex={-1} onClick={closeMessage} />}

      {panelVisible && activeInsight && card && (
        <section className={`pusula-guide__speech tp-pc is-${card.tone}`} role="dialog" aria-label="Pusula önerisi">
          <header className="tp-pc-head">
            <div className="tp-pc-top">
              <span className="tp-pc-tone"><ToneIcon size={16} strokeWidth={2.5} aria-hidden="true" />{TONE[card.tone].label}</span>
              <button type="button" className="pusula-guide__close" onClick={closeMessage} aria-label="Pusula mesajını kapat"><X size={19} aria-hidden="true" /></button>
            </div>
            <h2>{card.title}</h2>
            {(activeInsight.fieldName || activeInsight.observationDate) && (
              <p className="pusula-guide__context">
                {activeInsight.fieldName && <strong>{activeInsight.fieldName}</strong>}
                {activeInsight.observationDate && (
                  <time>{/^\d{4}-\d{2}-\d{2}/.test(activeInsight.observationDate)
                    ? new Date(activeInsight.observationDate.slice(0, 10) + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
                    : activeInsight.observationDate}</time>
                )}
              </p>
            )}
          </header>

          <div className="tp-pc-body">
            <div className="pusula-guide__structured">
              {card.detail && <p className="tp-pc-detail">{card.detail}</p>}

              {card.actions.length > 0 && (
                <div className="tp-pc-do">
                  <h3>Ne yapabilirsin?</h3>
                  <ul>
                    {card.actions.map((action) => (
                      <li key={action.text} className={action.tone ? `is-${action.tone}` : undefined}>
                        <span aria-hidden="true"><ChevronRight size={16} strokeWidth={3} /></span>
                        <p>{action.text}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {card.reasons.length > 0 && (
                <div className="tp-pc-why">
                  <h3>Neden?</h3>
                  <ul>{card.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                </div>
              )}
            </div>

            {activeInsight.openAction && onOpenAction && (
              <button
                type="button"
                className="tp-pc-go"
                onClick={() => onOpenAction(activeInsight.openAction!.screen, activeInsight.openAction!.contentId)}
              >
                {activeInsight.openAction.label}<ChevronRight size={18} aria-hidden="true" />
              </button>
            )}

            {activeInsight.followUpAction?.fieldId && (
              <div className="pusula-guide__calendar-action" aria-label="İşlem sonu gözlem">
                <label htmlFor="pusula-followup-note">Tarlada ne değişti?</label>
                <div className="pusula-guide__followup-options">
                  {([
                    ['improved', 'İyileşme var'],
                    ['unchanged', 'Değişmedi'],
                    ['worsened', 'Kötüleşti'],
                    ['uncertain', 'Emin değilim'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={followUpSaving || Boolean(followUpAnswer)}
                      aria-pressed={followUpAnswer === value}
                      onClick={() => void saveFollowUp(value)}
                    >{followUpAnswer === value ? '✓ ' : ''}{label}</button>
                  ))}
                </div>
                {!followUpAnswer && (
                  <textarea
                    id="pusula-followup-note"
                    maxLength={450}
                    rows={2}
                    value={followUpNote}
                    onChange={event => { keepOpenRef.current = true; setFollowUpNote(event.target.value); }}
                    placeholder="İstersen kısa bir gözlem ekle (isteğe bağlı)"
                  />
                )}
                {followUpMessage && <p role="status">{followUpMessage}</p>}
                <small>Bu kayıt bir hastalık teşhisi değildir. Gözlemini daha sonra Tarla Defteri’nde inceleyebilirsin.</small>
              </div>
            )}

            {activeInsight.calendarAction?.fieldId && (
              <div className="pusula-guide__calendar-action">
                <label htmlFor="pusula-plan-date">Planın tarihi</label>
                <div className="pusula-guide__calendar-controls">
                  <input
                    id="pusula-plan-date"
                    type="date"
                    value={calendarDate}
                    onChange={(event) => {
                      keepOpenRef.current = true;
                      setCalendarDate(event.target.value);
                    }}
                  />
                  <button
                    type="button"
                    disabled={calendarSaving || !calendarDate}
                    onClick={() => void saveCalendarAction()}
                  >
                    <CalendarPlus size={18} aria-hidden="true" />{calendarSaving ? 'Ekleniyor…' : 'Takvime ekle'}
                  </button>
                </div>
                {calendarMessage && <p role="status">{calendarMessage}</p>}
              </div>
            )}

            {(Boolean(activeInsight.sources?.length) || activeInsight.guven_skoru || !!activeInsight.puan_odulu) && (
              <details className="pusula-guide__evidence">
                <summary><span>Birlikte incelenen veriler</span><ChevronDown size={16} aria-hidden="true" /></summary>
                {Boolean(activeInsight.sources?.length) && <p>{activeInsight.sources?.slice(0, 5).join(' · ')}</p>}
                {activeInsight.guven_skoru && <p>Güven: {activeInsight.guven_skoru}</p>}
                {!!activeInsight.puan_odulu && <p>+{activeInsight.puan_odulu} puan</p>}
              </details>
            )}

            <div className="pusula-guide__feedback">
              <span className="pusula-guide__feedback-label">
                {feedbackSaving
                  ? 'Kaydediliyor…'
                  : feedback
                    ? 'Teşekkürler, aldım'
                    : 'Bu öneri nasıldı?'}
              </span>

              <div className="pusula-guide__feedback-actions">
                <button
                  type="button"
                  className={`pusula-guide__feedback-button pusula-guide__feedback-button--like${
                    feedback?.liked === true ? ' is-selected' : ''
                  }`}
                  aria-pressed={feedback?.liked === true}
                  onClick={() => {
                    setShowDislikeReasons(false);
                    void submitFeedback(true);
                    window.setTimeout(closeMessage, 280);
                  }}
                >
                  <ThumbsUp size={16} aria-hidden="true" />
                  Beğendim
                </button>

                <button
                  type="button"
                  className={`pusula-guide__feedback-button pusula-guide__feedback-button--dislike${
                    feedback?.liked === false ? ' is-selected' : ''
                  }`}
                  aria-pressed={feedback?.liked === false}
                  onClick={() => {
                    setShowDislikeReasons(true);
                    void submitFeedback(
                      false,
                      feedback?.liked === false ? feedback.reason : null,
                    );
                  }}
                >
                  <ThumbsDown size={16} aria-hidden="true" />
                  Beğenmedim
                </button>
              </div>

              {showDislikeReasons && feedback?.liked === false && (
                <div
                  className="pusula-guide__feedback-reasons"
                  aria-label="Beğenmeme nedeni"
                >
                  {feedbackReasonOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={
                        feedback.reason === option.value ? 'is-selected' : ''
                      }
                      aria-pressed={feedback.reason === option.value}
                      onClick={() => {
                        void submitFeedback(false, option.value);
                        window.setTimeout(closeMessage, 280);
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
