import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe2,
  MapPinned,
  RefreshCw,
  Star,
  X,
} from 'lucide-react';
import { supabase } from '../../supabaseClient';
import { maybeShowFreeInterstitial } from '../../monetization/adRuntime';
import ContentBriefView from './ContentBriefView';
import { briefOf, placeLabel, topicLabel } from './contentBrief';
import { CONTENT_COVERS, type ContentCover } from './contentCovers';
import { topicCover } from './contentTopics';
import './PublishedAgriNewsBridge.css';

type ContentTab = 'turkey' | 'world' | 'articles';
type WorldFilter = 'all' | 'markets' | 'agtech' | 'policy';

type SourceRef = {
  source_name?: unknown;
  url?: unknown;
  title?: unknown;
  published_at?: unknown;
};

type ChartData = {
  title?: string | null;
  type?: 'bar' | 'line' | string | null;
  labels?: string[] | null;
  values?: number[] | null;
  unit?: string | null;
};

type TableData = {
  title?: string | null;
  columns?: string[] | null;
  rows?: Array<Array<string | number | null>> | null;
};

type DetailBlock = {
  lead?: string | null;
  what_happened?: string | null;
  where_when?: string | null;
  background?: string | null;
  why_it_matters?: string | null;
  producer_impact?: string | null;
  market_impact?: string | null;
  source_note?: string | null;
};

type StructuredBody = {
  detail?: DetailBlock | null;
  problem?: string | null;
  findings?: string[] | null;
  practical_takeaway?: string | null;
  chart_data?: ChartData | null;
  table_data?: TableData | null;
};

type R2Payload = {
  title?: string;
  summary?: string;
  coverage?: {
    scope?: 'turkey' | 'world';
    country_code?: string | null;
    country_name?: string | null;
    location?: string | null;
    event_date?: string | null;
  };
  category?: string;
  tags?: string[];
  crops?: string[];
  detail?: DetailBlock;
  findings?: string[];
  practical_takeaway?: string;
  chart_data?: ChartData | null;
  table_data?: TableData | null;
  source?: {
    name?: string | null;
    url?: string | null;
    title?: string | null;
    published_at?: string | null;
    doi?: string | null;
    author?: string | null;
    institution?: string | null;
  };
};

type LiveContentRow = {
  id: string;
  content_type: 'news' | 'knowledge';
  content_subtype: string | null;
  title: string;
  excerpt: string | null;
  body: string;
  structured_body: StructuredBody | null;
  category: string | null;
  tags: string[] | null;
  crop_tags: string[] | null;
  source_refs: SourceRef[] | null;
  doi_number: string | null;
  author_text: string | null;
  institution_text: string | null;
  reading_time_minutes: number | null;
  published_at: string | null;
  updated_at: string;
  views_count: number;
  rating_sum: number;
  rating_count: number;
  average_rating: number | string;
  coverage_scope: 'turkey' | 'world' | null;
  country_code: string | null;
  country_name: string | null;
  location_text: string | null;
  event_date: string | null;
  payload_public_url: string | null;
  payload_status: string | null;
  image_status: string | null;
};

type ImageRow = {
  content_id: string | null;
  public_url: string | null;
  original_url: string | null;
  credit_text: string | null;
  is_cover: boolean;
};

type RatingRow = {
  content_id: string;
  rating: number;
};

function safeArray<T>(value: T[] | null | undefined) {
  return Array.isArray(value) ? value : [];
}

function fmtDate(value: string | null | undefined) {
  if (!value) return 'Tarih belirtilmedi';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function numberValue(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sourceName(item: LiveContentRow) {
  const value = item.source_refs?.[0]?.source_name;
  return typeof value === 'string' && value.trim()
    ? value
    : item.institution_text || 'TarlaPusula kaynak ağı';
}

function sourceUrl(item: LiveContentRow) {
  const value = item.source_refs?.[0]?.url;
  return typeof value === 'string' ? value : '';
}

function doiUrl(doi: string | null) {
  if (!doi) return '';
  const normalized = doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  return normalized ? `https://doi.org/${normalized}` : '';
}

function worldBucket(item: LiveContentRow): Exclude<WorldFilter, 'all'> {
  const source = sourceName(item).toLocaleLowerCase('tr-TR');
  const text = [
    item.title,
    item.excerpt,
    item.body,
    item.category,
    ...(item.tags ?? []),
    ...(item.crop_tags ?? []),
    source,
  ].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR');

  if (
    /agfunder|croplife|successful farming · agtech|global agriculture/.test(source) ||
    /\b(agtech|precision|hassas tarım|yapay zek|artificial intelligence|robot|otonom|autonom|drone|dijital tarım|digital farming|sensör|sensor|uydu|satellite|biyolojik|biological|gen düzen|gene edit|smart tech|spraying technology)\b/.test(text)
  ) {
    return 'agtech';
  }

  if (
    /world grain|western producer|farm progress|successful farming · markets|successful farming · crops/.test(source) ||
    /\b(emtia|commodity|wheat|buğday|corn|mısır|soy|soya|canola|kanola|grain|tahıl|pulse|bakliyat|market|fiyat|price|export|import|ihracat|ithalat|stok|stock|futures|trade|ticaret|rekolte|yield)\b/.test(text)
  ) {
    return 'markets';
  }

  return 'policy';
}

function contentTopic(item: LiveContentRow) {
  const category = item.category?.trim() || '';
  if (item.content_subtype !== 'article' || (category && category.toLocaleLowerCase('tr-TR') !== 'bilimsel makale')) {
    return category || 'Tarım Gündemi';
  }
  // Older articles all used the generic "Bilimsel Makale" label. Display a
  // more informative subject without changing stored editorial metadata.
  const text = [item.title,item.excerpt,...(item.tags??[])].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR');
  if (['hastalık','zararlı','böcek','mantar','pas hastal','fungal','pest','disease','virüs'].some(x=>text.includes(x))) return 'Bitki Sağlığı';
  if (['sulama','su yönetimi','su stresi','irrigation','water use'].some(x=>text.includes(x))) return 'Sulama ve Su';
  if (['kurak','don','iklim','drought','frost','climate'].some(x=>text.includes(x))) return 'İklim ve Risk';
  if (['toprak','gübre','besin','azot','mikrob','soil','nutrient','fertiliz'].some(x=>text.includes(x))) return 'Toprak ve Besleme';
  if (['uydu','ndvi','drone','hassas tarım','sensör','remote sensing','satellite'].some(x=>text.includes(x))) return 'Tarım Teknolojisi';
  if (['ıslah','tohum','genotip','çeşit','breeding','variety'].some(x=>text.includes(x))) return 'Çeşit ve Islah';
  if (['hasat','verim','kalite','depolama','yield','harvest','storage'].some(x=>text.includes(x))) return 'Verim ve Hasat';
  return 'Tarımsal Araştırma';
}

function categoryLabel(item: LiveContentRow) {
  return topicLabel(contentTopic(item));
}

function placeOf(item: LiveContentRow, extra?: string | null) {
  return placeLabel(item.location_text) || placeLabel(extra);
}

// Stay close to publication order, but don't present three identical subjects
// in sequence when a different recent subject is available nearby.
function diversifyPublished(rows: LiveContentRow[]) {
  const remaining = [...rows];
  const result: LiveContentRow[] = [];
  while (remaining.length) {
    const lastTwo = result.slice(-2).map(contentTopic);
    const index = remaining.slice(0,8).findIndex(item=>!lastTwo.includes(contentTopic(item)));
    result.push(remaining.splice(index<0?0:index,1)[0]);
  }
  return result;
}

function chartRows(chart: ChartData | null | undefined) {
  const labels = safeArray(chart?.labels);
  const values = safeArray(chart?.values).map(Number);
  if (!labels.length || labels.length !== values.length || values.some((value) => !Number.isFinite(value))) return [];
  return labels.map((label, index) => ({ label, value: values[index] }));
}

function ArticleChart({ chart }: { chart: ChartData }) {
  const rows = chartRows(chart);
  if (!rows.length) return null;
  const isLine = chart.type === 'line';
  return (
    <section className="tp-content-chart">
      <header><span>ARAŞTIRMA VERİSİ</span><strong>{chart.title || 'Sayısal karşılaştırma'}</strong></header>
      <div className="tp-content-chart__canvas">
        <ResponsiveContainer width="100%" height="100%">
          {isLine ? (
            <LineChart data={rows} margin={{ top: 10, right: 12, bottom: 8, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12.5 }} interval={0} />
              <YAxis tick={{ fontSize: 12.5 }} />
              <Tooltip formatter={(value) => [`${value}${chart.unit ? ` ${chart.unit}` : ''}`, 'Değer']} />
              <Line type="monotone" dataKey="value" stroke="currentColor" strokeWidth={2.2} dot={{ r: 3 }} />
            </LineChart>
          ) : (
            <BarChart data={rows} margin={{ top: 10, right: 12, bottom: 8, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12.5 }} interval={0} />
              <YAxis tick={{ fontSize: 12.5 }} />
              <Tooltip formatter={(value) => [`${value}${chart.unit ? ` ${chart.unit}` : ''}`, 'Değer']} />
              <Bar dataKey="value" fill="currentColor" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function ArticleTable({ table }: { table: TableData }) {
  const columns = safeArray(table.columns);
  const rows = safeArray(table.rows);
  if (!columns.length || !rows.length) return null;
  return (
    <section className="tp-content-table-card">
      {table.title ? <strong>{table.title}</strong> : null}
      <div className="tp-content-table-scroll">
        <table>
          <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`${rowIndex}-${row.join('-')}`}>
                {columns.map((_, columnIndex) => <td key={columnIndex}>{String(row[columnIndex] ?? '—')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Elle seçilen kapak → onaylı görsel → konunun fotoğrafı. */
function ContentImage({ image, cover, title, className = '', alt = '' }: { image?: ImageRow; cover: ContentCover | null; title: string; className?: string; alt?: string }) {
  const list = useMemo(
    () => [cover ? CONTENT_COVERS[cover] : '', image?.public_url?.trim(), image?.original_url?.trim(), CONTENT_COVERS[topicCover(title)]].filter((url): url is string => Boolean(url)),
    [cover, image?.public_url, image?.original_url, title],
  );
  const [step, setStep] = useState(0);
  useEffect(() => { setStep(0); }, [list]);
  return (
    <img className={className || undefined} src={list[Math.min(step, list.length - 1)]} alt={alt} loading="lazy" decoding="async"
      onError={() => setStep((current) => Math.min(current + 1, list.length - 1))} />
  );
}

function RatingStars({ value, average, count, disabled, onRate }: {
  value: number;
  average: number;
  count: number;
  disabled?: boolean;
  onRate: (rating: number) => void;
}) {
  return (
    <div className="tp-rating" onClick={(event) => event.stopPropagation()}>
      <div>
        {[1, 2, 3, 4, 5].map((star) => (
          <button type="button" key={star} disabled={disabled} onClick={() => onRate(star)} aria-label={`${star} yıldız ver`}>
            <Star size={17} fill={star <= value ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <span>{count > 0 ? `${average.toFixed(1)} · ${count} oy` : 'Henüz puan yok'}</span>
    </div>
  );
}

export default function PublishedAgriNewsBridge({ onOpenSupport }: { onOpenSupport?: () => void }) {
  const [activeTab, setActiveTab] = useState<ContentTab>('turkey');
  const [worldFilter, setWorldFilter] = useState<WorldFilter>('all');
  const [news, setNews] = useState<LiveContentRow[]>([]);
  const [articles, setArticles] = useState<LiveContentRow[]>([]);
  const [images, setImages] = useState<Record<string, ImageRow>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [authUserId, setAuthUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<LiveContentRow | null>(null);
  const [detailPayload, setDetailPayload] = useState<R2Payload | null>(null);
  const [ratingBusyId, setRatingBusyId] = useState('');
  const railRef = useRef<HTMLDivElement | null>(null);
  const detailRequestRef = useRef(0);

  const loadPublished = async () => {
    setLoading(true);
    setError('');
    try {
      const columns = [
        'id','content_type','content_subtype','title','excerpt','body','structured_body','category','tags','crop_tags','source_refs',
        'doi_number','author_text','institution_text','reading_time_minutes','published_at','updated_at','views_count','rating_sum','rating_count','average_rating',
        'coverage_scope','country_code','country_name','location_text','event_date','payload_public_url','payload_status','image_status',
      ].join(',');

      const [newsResult, articleResult, authResult] = await Promise.all([
        supabase.from('content_items').select(columns).eq('status', 'published').eq('content_type', 'news').order('published_at', { ascending: false }).limit(60),
        supabase.from('content_items').select(columns).eq('status', 'published').eq('content_subtype', 'article').order('published_at', { ascending: false }).limit(60),
        supabase.auth.getUser(),
      ]);

      if (newsResult.error) throw newsResult.error;
      if (articleResult.error) throw articleResult.error;

      const nextNews = (newsResult.data ?? []) as unknown as LiveContentRow[];
      const nextArticles = (articleResult.data ?? []) as unknown as LiveContentRow[];
      setNews(nextNews);
      setArticles(nextArticles);

      const ids = [...new Set([...nextNews, ...nextArticles].map((item) => item.id))];
      if (ids.length) {
        const imageResult = await supabase
          .from('content_images')
          .select('content_id,public_url,original_url,credit_text,is_cover')
          .in('content_id', ids)
          .eq('status', 'approved')
          .order('is_cover', { ascending: false });
        if (imageResult.error) throw imageResult.error;
        const imageMap: Record<string, ImageRow> = {};
        ((imageResult.data ?? []) as ImageRow[]).forEach((image) => {
          if (!image.content_id || imageMap[image.content_id]) return;
          imageMap[image.content_id] = image;
        });
        setImages(imageMap);
      } else {
        setImages({});
      }

      const userId = authResult.data.user?.id ?? '';
      setAuthUserId(userId);
      if (userId && nextArticles.length) {
        const ratingResult = await supabase.from('content_ratings').select('content_id,rating').in('content_id', nextArticles.map((item) => item.id));
        if (!ratingResult.error) {
          const nextRatings: Record<string, number> = {};
          ((ratingResult.data ?? []) as RatingRow[]).forEach((row) => { nextRatings[row.content_id] = row.rating; });
          setRatings(nextRatings);
        }
      } else {
        setRatings({});
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Tarım Gündemi yüklenemedi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadPublished(); }, []);

  const turkeyNews = useMemo(() => diversifyPublished(news.filter((item) => item.coverage_scope !== 'world')), [news]);
  const worldNews = useMemo(() => diversifyPublished(news.filter((item) => item.coverage_scope === 'world')), [news]);
  const variedArticles = useMemo(() => diversifyPublished(articles), [articles]);
  const worldCounts = useMemo(() => ({
    all: worldNews.length,
    markets: worldNews.filter((item) => worldBucket(item) === 'markets').length,
    agtech: worldNews.filter((item) => worldBucket(item) === 'agtech').length,
    policy: worldNews.filter((item) => worldBucket(item) === 'policy').length,
  }), [worldNews]);
  const filteredWorldNews = useMemo(
    () => worldFilter === 'all' ? worldNews : worldNews.filter((item) => worldBucket(item) === worldFilter),
    [worldFilter, worldNews],
  );
  const visibleNews = activeTab === 'world' ? filteredWorldNews : turkeyNews;

  const closeDetail = () => {
    const wasReading = Boolean(detail);
    detailRequestRef.current += 1;
    setDetail(null);
    setDetailPayload(null);

    // A natural transition: never interrupt someone while reading an article.
    if (wasReading) {
      void maybeShowFreeInterstitial('agenda_deep_read').catch((cause) => {
        console.warn('[TarlaPusula Gündem] Reklam gösterilemedi:', cause);
      });
    }
  };

  const openDetail = async (item: LiveContentRow) => {
    const requestId = ++detailRequestRef.current;

    // Haberi/makaleyi ilk dokunuşta aç. Reklam kontrolü veya ağ isteği
    // modalın görünmesini asla engellememeli (özellikle iOS native).
    setDetail(item);
    setDetailPayload(null);
    const hasPayload = Boolean(item.payload_public_url && item.payload_status === 'ready');

    if (authUserId) void supabase.rpc('content_record_view', { p_content_id: item.id });

    if (!hasPayload) return;
    try {
      const response = await fetch(item.payload_public_url!, { headers: { Accept: 'application/json' } });
      if (response.ok) {
        const nextPayload = (await response.json()) as R2Payload;
        // Kullanıcı başka içeriğe geçtiyse önceki yanıt yeni detaya karışmasın.
        if (requestId === detailRequestRef.current) setDetailPayload(nextPayload);
      }
    } catch {
      // R2 paketi açılamazsa Supabase içeriği gösterilmeye devam eder.
    }
  };

  // A Pusula "Makaleyi/Haberi incele" action opens the exact, published
  // content item after Gündem has loaded it. IDs are not treated as URLs.
  useEffect(() => {
    if (loading) return;
    let targetId = '';
    try { targetId = window.sessionStorage.getItem('tp_pusula_content_open_v1') || ''; }
    catch { return; }
    if (!targetId) return;
    const item = [...articles, ...news].find((candidate) => candidate.id === targetId);
    if (!item) return;
    try { window.sessionStorage.removeItem('tp_pusula_content_open_v1'); }
    catch { /* Fallback to showing article even if storage is unavailable. */ }
    setActiveTab(item.content_subtype === 'article'
      ? 'articles'
      : item.coverage_scope === 'world' ? 'world' : 'turkey');
    void openDetail(item);
  }, [loading, news, articles]);

  const rateArticle = async (contentId: string, rating: number) => {
    if (!authUserId) { setError('Makale puanlamak için giriş yapmalısın.'); return; }
    setRatingBusyId(contentId);
    try {
      const { error: ratingError } = await supabase.from('content_ratings').upsert({ content_id: contentId, user_id: authUserId, rating, updated_at: new Date().toISOString() }, { onConflict: 'content_id,user_id' });
      if (ratingError) throw ratingError;
      setRatings((current) => ({ ...current, [contentId]: rating }));
      await loadPublished();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Puan kaydedilemedi.');
    } finally {
      setRatingBusyId('');
    }
  };

  const scrollRail = (direction: -1 | 1) => {
    const node = railRef.current;
    if (!node) return;
    node.scrollBy({ left: direction * Math.max(280, node.clientWidth * 0.86), behavior: 'smooth' });
  };

  const feed = (
    <section className="tp-content-hub" aria-label="Tarım Gündemi">
      <header className="tp-content-hub__header tp-content-hub__header--clean">
        <div>
          <span>GÜNCEL · SADE · ÜRETİCİ ODAKLI</span>
          <h2>Tarım Gündemi</h2>
          <p>Tarlana, ürününe ve tarıma dair önemli gelişmeler.</p>
        </div>
        <button type="button" className="tp-content-refresh tp-content-refresh--icon" onClick={() => void loadPublished()} disabled={loading} aria-label="Gündemi yenile" title="Yenile">
          <RefreshCw size={17} className={loading ? 'spin' : ''} />
        </button>
      </header>

      <nav className="tp-content-tabs tp-content-tabs--clean" aria-label="Tarım Gündemi sekmeleri">
        <button type="button" className={activeTab === 'turkey' ? 'active' : ''} onClick={() => setActiveTab('turkey')}>
          <MapPinned size={15} /> Türkiye <small>{turkeyNews.length}</small>
        </button>
        <button type="button" className={activeTab === 'world' ? 'active' : ''} onClick={() => setActiveTab('world')}>
          <Globe2 size={15} /> Dünya <small>{worldNews.length}</small>
        </button>
        <button type="button" className={activeTab === 'articles' ? 'active' : ''} onClick={() => setActiveTab('articles')}>
          <BookOpen size={15} /> Makaleler <small>{articles.length}</small>
        </button>
        <button type="button" onClick={() => onOpenSupport?.()}>
          <Calculator size={15} /> Destekler
        </button>
      </nav>

      {activeTab === 'world' ? (
        <nav className="tp-world-news-filters" aria-label="Dünyadan Haberler filtreleri">
          <button type="button" className={worldFilter === 'all' ? 'active' : ''} onClick={() => setWorldFilter('all')}>
            Tümü <small>{worldCounts.all}</small>
          </button>
          <button type="button" className={worldFilter === 'markets' ? 'active' : ''} onClick={() => setWorldFilter('markets')}>
            Piyasalar / Emtia <small>{worldCounts.markets}</small>
          </button>
          <button type="button" className={worldFilter === 'agtech' ? 'active' : ''} onClick={() => setWorldFilter('agtech')}>
            AgTech <small>{worldCounts.agtech}</small>
          </button>
          <button type="button" className={worldFilter === 'policy' ? 'active' : ''} onClick={() => setWorldFilter('policy')}>
            Politika / İklim <small>{worldCounts.policy}</small>
          </button>
        </nav>
      ) : null}

      {error ? <div className="tp-content-message error"><span>{error}</span><button type="button" onClick={() => setError('')}>Kapat</button></div> : null}

      {loading && !news.length && !articles.length ? (
        <div className="tp-content-state">Tarım Gündemi yükleniyor…</div>
      ) : activeTab !== 'articles' ? (
        visibleNews.length ? (
          <div className="tp-news-carousel-wrap">
            <div className="tp-news-carousel-controls">
              <button type="button" onClick={() => scrollRail(-1)}><ChevronLeft size={18} /></button>
              <button type="button" onClick={() => scrollRail(1)}><ChevronRight size={18} /></button>
            </div>
            <div className="tp-news-carousel" ref={railRef}>
              {visibleNews.map((item) => {
                const image = item.image_status === 'ready' ? images[item.id] : undefined;
                const brief = briefOf(item);
                return (
                  <article key={item.id} className="tp-news-slide" onClick={() => void openDetail(item)}>
                    <div className="tp-news-slide__media">
                      <ContentImage image={image} cover={brief.cover} title={item.title} alt={brief.title} />
                      <span>{categoryLabel(item)}</span>
                    </div>
                    <div className="tp-news-slide__body">
                      <div className="tp-news-slide__meta"><time>{fmtDate(item.event_date || item.published_at)}</time></div>
                      {placeOf(item) ? <small className="tp-news-location"><MapPinned size={12} /> {placeOf(item)}</small> : null}
                      <h3>{brief.title}</h3>
                      <p>{brief.short}</p>
                      <footer><small>{sourceName(item)}</small><button type="button" onClick={(event) => { event.stopPropagation(); void openDetail(item); }}>Haberi aç →</button></footer>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : <div className="tp-content-state">Bu başlıkta henüz haber yok.</div>
      ) : articles.length ? (
        <div className="tp-research-list tp-research-list--compact">
          {variedArticles.map((item) => { const brief = briefOf(item); return (
            <article key={item.id} className="tp-research-card tp-research-card--compact" onClick={() => void openDetail(item)}>
              <ContentImage className="tp-research-card__thumb" image={images[item.id]} cover={brief.cover} title={item.title} />
              <div className="tp-research-card__compact-copy">
                <div className="tp-research-card__meta">
                  <span>{categoryLabel(item)}</span>
                  <time>{fmtDate(item.event_date || item.published_at)}</time>
                </div>
                <h3>{brief.title}</h3>
                <p>{brief.short}</p>
              </div>
              <button
                type="button"
                className="tp-research-card__open"
                aria-label={`${brief.title} makalesini aç`}
                onClick={(event) => {
                  event.stopPropagation();
                  void openDetail(item);
                }}
              >
                <ChevronRight size={17} />
              </button>
            </article>
          ); })}
        </div>
      ) : <div className="tp-content-state">Henüz yayında makale yok.</div>}
    </section>
  );

  const payload = detailPayload;
  const detailStructured = detail?.structured_body;
  const chart = payload?.chart_data ?? detailStructured?.chart_data ?? null;
  const table = payload?.table_data ?? detailStructured?.table_data ?? null;
  const brief = detail ? briefOf(detail) : null;

  const modal = detail && brief ? createPortal(
    <div className="tp-content-modal-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) closeDetail(); }}>
      <article className="tp-content-modal" role="dialog" aria-modal="true">
        <header className="tp-content-modal__head">
          <div><span>{detail.content_subtype === 'article' ? 'MAKALE' : detail.coverage_scope === 'world' ? 'DÜNYADA TARIM' : 'ÜLKEMİZDE TARIM'}</span><small>{detail.content_subtype === 'article' ? 'Makale tarihi: ' : ''}{fmtDate(payload?.coverage?.event_date || detail.event_date || detail.published_at)}{placeOf(detail, payload?.coverage?.location) ? ` · ${placeOf(detail, payload?.coverage?.location)}` : ''}</small></div>
          <button type="button" onClick={closeDetail} aria-label="Kapat"><X size={20} /></button>
        </header>
        <div className="tp-content-modal__body">
          <figure className="tp-content-modal__cover"><ContentImage image={images[detail.id]} cover={brief.cover} title={detail.title} alt={brief.title} />{!brief.cover && images[detail.id]?.credit_text ? <figcaption>Fotoğraf: {images[detail.id]?.credit_text}</figcaption> : null}</figure>
          <h2>{brief.title}</h2>
          <ContentBriefView brief={brief} paper={detail.content_subtype === 'article'} />
          {chart ? <ArticleChart chart={chart} /> : null}
          {table ? <ArticleTable table={table} /> : null}

          {detail.content_subtype === 'article' ? (
            <section className="tp-content-article-rating">
              <span>MAKALEYİ PUANLA</span>
              <RatingStars
                value={ratings[detail.id] ?? 0}
                average={numberValue(detail.average_rating)}
                count={detail.rating_count ?? 0}
                disabled={ratingBusyId === detail.id}
                onRate={(value) => void rateArticle(detail.id, value)}
              />
            </section>
          ) : null}

          <section className="tp-content-source-box">
            <span>KAYNAK</span>
            <strong>{payload?.source?.name || sourceName(detail)}</strong>
            {payload?.source?.published_at ? <small>Kaynak tarihi: {fmtDate(payload.source.published_at)}</small> : null}
            {detail.doi_number ? <a href={doiUrl(detail.doi_number)} target="_blank" rel="noreferrer">DOI'yi aç <ExternalLink size={14} /></a> : sourceUrl(detail) ? <a href={sourceUrl(detail)} target="_blank" rel="noreferrer">Orijinal kaynağı aç <ExternalLink size={14} /></a> : null}
          </section>
        </div>
      </article>
    </div>, document.body) : null;

  return <>{feed}{modal}</>;
}
