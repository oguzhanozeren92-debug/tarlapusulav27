import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  RefreshCw,
  Search,
  Sprout,
  X,
} from 'lucide-react';
import { supabase } from '../../../supabaseClient';
import { isRelevantGuideImage } from '../services/guideImageRelevance';
import { GUIDE_COVERS } from '../services/guideCovers';
import { TOPIC_ORDER, pickedCover, placeGuide } from '../services/guideTopics';
import './KnowledgeLibrary.css';

type GuideData = {
  quick_answer?: string | null;
  why_it_matters?: string | null;
  when_to_check?: string[] | null;
  what_to_look_for?: string[] | null;
  field_check_steps?: string[] | null;
  decision_rules?: string[] | null;
  management_steps?: string[] | null;
  prevention?: string[] | null;
  common_mistakes?: string[] | null;
  avoid?: string[] | null;
  turkey_note?: string | null;
  producer_value_score?: number | null;
};

type GuideCardData = {
  title?: string | null;
  summary?: string | null;
  points?: string[] | null;
  practice?: string | null;
  caution?: string | null;
  word_count?: number | null;
  region?: string | null;
  topic?: string | null;
};

type KnowledgeStructuredBody = {
  guide_card?: GuideCardData | null;
  crop_matches?: string[] | null;
  topic?: string | null;
  guide?: GuideData | null;
};

type KnowledgeRow = {
  id: string;
  title: string;
  excerpt: string | null;
  body: string | null;
  category: string | null;
  tags: string[] | null;
  crop_tags: string[] | null;
  source_refs: Array<Record<string, unknown>> | null;
  structured_body: KnowledgeStructuredBody | null;
  published_at?: string | null;
};

type KnowledgeImage = {
 id:string;
 content_id:string|null;
 public_url:string|null;
 original_url:string|null;
 caption:string|null;
 is_cover:boolean;
 license_type:string|null;
 sort_order:number|null;
};
type KnowledgeCard = {
  topicId: string;
  topicName: string;
  subName: string;
  cover: string;
  topicCover: string;
 images:KnowledgeImage[];
  id: string;
  category: string;
  title: string;
  summary: string;
  fullBody: string;
  highlights: string[];
  details: string[];
  crops: string[];
  sourceName: string;
  sourceUrl: string;
  quality: number;
  publishedAt: string | null;
  guideCard: GuideCardData | null;
  sourceDetail: string;
  sourceReason: string;
};

type KnowledgeLibraryProps = {
  fieldCrops?: string[];
};

const normalize = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const uniqueText = (values: Array<string | null | undefined>) =>
  [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))];

const sourceName = (row: KnowledgeRow) => {
  const first = row.source_refs?.[0];
  return typeof first?.source_name === 'string' && first.source_name.trim()
    ? first.source_name.trim()
    : 'Kaynak';
};

const sourceUrl = (row: KnowledgeRow) => {
  const first = row.source_refs?.[0];
  return typeof first?.url === 'string' ? first.url : '';
};

const cropNames = (row: KnowledgeRow) =>
  uniqueText([
    ...(row.crop_tags ?? []),
    ...(row.structured_body?.crop_matches ?? []),
  ]);

const pickHighlights = (guide: GuideData | null | undefined) => {
  if (!guide) return [];
  return uniqueText([
    ...(guide.what_to_look_for ?? []).slice(0, 1),
    ...(guide.when_to_check ?? []).slice(0, 1),
    ...(guide.management_steps ?? []).slice(0, 1),
  ]).slice(0, 3);
};

const pickDetails = (guide: GuideData | null | undefined) => {
  if (!guide) return [];
  return uniqueText([
    ...(guide.field_check_steps ?? []),
    ...(guide.decision_rules ?? []),
    ...(guide.prevention ?? []),
    ...(guide.common_mistakes ?? []).map((item) => `Sık hata: ${item}`),
    ...(guide.avoid ?? []).map((item) => `Kaçın: ${item}`),
    guide.turkey_note || '',
  ]).slice(0, 8);
};

const toCard = (row: KnowledgeRow, allImages: KnowledgeImage[]): KnowledgeCard => {
  const guide = row.structured_body?.guide;
  const relevantImages = allImages.filter(image => image.content_id === row.id
    && isRelevantGuideImage(image, {
      title: row.title,
      summary: row.structured_body?.guide_card?.summary || row.excerpt,
      topic: row.structured_body?.guide_card?.topic || row.structured_body?.topic,
    })
  ).sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || (a.sort_order ?? 50) - (b.sort_order ?? 50));
  const category = row.category || row.structured_body?.topic || 'Genel Bilgi';
  const { topic, sub } = placeGuide({ title: row.title, category });
  const picked = pickedCover(row.title);
  return {
    id: row.id,
    images: relevantImages,
    topicId: topic.id,
    topicName: topic.name,
    subName: sub.name,
    // Elle seçilen kapak → kartın onaylı görseli → alt başlığın fotoğrafı
    cover: picked ? GUIDE_COVERS[picked] : relevantImages[0]?.public_url || GUIDE_COVERS[sub.cover],
    topicCover: GUIDE_COVERS[topic.cover],
    category,
    title: row.title,
    summary: guide?.quick_answer || row.excerpt || row.body || 'Bilgi hazırlanıyor.',
    fullBody: String(row.body || '').trim(),
    highlights: pickHighlights(guide),
    details: pickDetails(guide),
    crops: cropNames(row),
    sourceName: sourceName(row),
    sourceUrl: sourceUrl(row),
    quality: Number(guide?.producer_value_score ?? 0),
    publishedAt: row.published_at ?? null,
    guideCard: row.structured_body?.guide_card ?? null,
    sourceDetail: [row.source_refs?.[0]?.publication_type, row.source_refs?.[0]?.language].filter((x): x is string => typeof x === 'string').join(' · '),
    sourceReason: typeof row.source_refs?.[0]?.reason === 'string' ? row.source_refs[0].reason : '',
  };
};

const matchesFieldCrop = (card: KnowledgeCard, fieldCrops: string[]) => {
  if (!fieldCrops.length) return false;
  const haystack = normalize(
    `${card.title} ${card.summary} ${card.highlights.join(' ')} ${card.category} ${card.crops.join(' ')}`,
  );

  return fieldCrops.some((crop) => {
    const key = normalize(crop);
    return key.length > 1 && haystack.includes(key);
  });
};

export default function KnowledgeLibrary({ fieldCrops = [] }: KnowledgeLibraryProps) {
  const [rows, setRows] = useState<KnowledgeRow[]>([]);
  const [images, setImages] = useState<KnowledgeImage[]>([]);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<KnowledgeCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const normalizedFieldCrops = useMemo(() => uniqueText(fieldCrops), [fieldCrops]);

  const loadCards = async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      // Bilgi Rehberi kullanıcı tarafında yalnızca admin onayından geçip
      // published durumuna alınmış rehberleri gösterir.
      const { data, error: fetchError } = await supabase
        .from('content_items')
        .select('id,title,excerpt,body,category,tags,crop_tags,source_refs,structured_body,published_at')
        .eq('status', 'published')
        .eq('content_type', 'knowledge')
        .eq('content_subtype', 'guide')
        .order('published_at', { ascending: false })
        .limit(300);

      if (fetchError) throw fetchError;
      const records = (data ?? []) as KnowledgeRow[];
      setRows(records);
      if (records.length) {
        // Only published content images are visible through the database's public SELECT policy.
        const { data: photoRows, error: photoError } = await supabase
          .from('content_images')
          .select('id,content_id,public_url,original_url,caption,is_cover,license_type,sort_order')
          .eq('status', 'approved')
          .in('content_id', records.map(row => row.id))
          .order('sort_order', { ascending: true });
        if (photoError) {
          console.warn('[Bilgi Rehberi] Onaylı görseller alınamadı:', photoError.message);
          setImages([]);
        } else {
          setImages((photoRows ?? []) as KnowledgeImage[]);
        }
      } else setImages([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Bilgi kartları yüklenemedi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadCards();
  }, []);

  const cards = useMemo(() => {
    return rows
      .map(row => toCard(row, images))
      .sort((a, b) => {
        const aMine = matchesFieldCrop(a, normalizedFieldCrops) ? 1 : 0;
        const bMine = matchesFieldCrop(b, normalizedFieldCrops) ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
        if (a.quality !== b.quality) return b.quality - a.quality;
        return a.title.localeCompare(b.title, 'tr');
      });
  }, [rows, images, normalizedFieldCrops]);

  const topicGroups = useMemo(() => TOPIC_ORDER.flatMap((id) => {
    const items = cards.filter((card) => card.topicId === id);
    if (!items.length) return [];
    return [{
      id, name: items[0].topicName, cover: items[0].topicCover, items,
      subs: [...new Set(items.map((card) => card.subName))],
      mine: items.filter((item) => matchesFieldCrop(item, normalizedFieldCrops)).length,
    }];
  }), [cards, normalizedFieldCrops]);
  const activeTopic = topicGroups.find((group) => group.id === selectedCategory) ?? null;

  const needle = normalize(query);

  const searchedCards = useMemo(() => {
    if (!needle) return [];
    return cards.filter((card) =>
      normalize(
        `${card.title} ${card.summary} ${card.highlights.join(' ')} ${card.details.join(' ')} ${card.category} ${card.topicName} ${card.subName} ${card.crops.join(' ')}`,
      ).includes(needle),
    );
  }, [cards, needle]);

  const categoryCards = useMemo(() => {
    if (!selectedCategory) return [];
    return cards.filter((card) => card.topicId === selectedCategory && (!selectedSub || card.subName === selectedSub));
  }, [cards, selectedCategory, selectedSub]);

  const shownCards = needle ? searchedCards : categoryCards;
  const cardListMode = Boolean(needle || selectedCategory);

  const closeDetail = () => setSelectedCard(null);

  return (
    <section className="tp-knowledge" aria-labelledby="knowledge-heading">
      <header className="tp-knowledge-head">
        <div>
          <p className="tp-knowledge-eyebrow">BİLGİ REHBERİ</p>
          <h1 id="knowledge-heading">
            {activeTopic && !needle ? activeTopic.name : 'Bir konu seç'}
          </h1>
          <p>
            {selectedCategory && !needle
              ? 'Okumak istediğin karta dokun.'
              : 'Önce konuyu, sonra kartı seç. Yalnız onaylanmış bilgiler var.'}
          </p>
        </div>

        <button
          type="button"
          className="tp-knowledge-refresh"
          onClick={() => void loadCards(true)}
          disabled={refreshing}
          aria-label="Bilgi Rehberini yenile"
        >
          <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} />
        </button>
      </header>

      {selectedCategory && !needle ? (
        <button
          type="button"
          className="tp-knowledge-back"
          onClick={() => { setSelectedCategory(null); setSelectedSub(null); }}
        >
          <ArrowLeft size={15} />
          Konulara dön
        </button>
      ) : null}

      {normalizedFieldCrops.length && !selectedCategory && !needle ? (
        <div className="tp-knowledge-crop-strip" aria-label="Tarlalarımdaki ürünler">
          <Sprout size={15} />
          <span>Öncelik:</span>
          {normalizedFieldCrops.slice(0, 4).map((crop) => <strong key={crop}>{crop}</strong>)}
        </div>
      ) : null}

      <label className="tp-knowledge-search">
        <Search size={16} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Bilgi kartı ara…"
        />
      </label>

      {error ? <div className="tp-knowledge-state is-error">{error}</div> : null}
      {loading ? <div className="tp-knowledge-state">Admin onaylı kartlar yükleniyor…</div> : null}

      {!loading && !cardListMode ? (
        <>
          <div className="tp-knowledge-section-title">
            <strong>Konular</strong>
            <span>{cards.length} onaylı kart</span>
          </div>

          <div className="tp-knowledge-topic-grid">
            {topicGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className="tp-kg-topic"
                onClick={() => { setSelectedCategory(group.id); setSelectedSub(null); }}
              >
                <img src={group.cover} alt="" loading="lazy" draggable={false} />
                <span>{group.items.length} kart</span>
                <strong>{group.name}</strong>
                <small>{group.mine ? `${group.mine} kart senin ürününle ilgili` : group.subs.slice(0, 3).join(', ')}</small>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {!loading && cardListMode ? (
        <>
          {activeTopic && !needle && activeTopic.subs.length > 1 ? (
            <div className="tp-kg-subs" role="group" aria-label="Alt başlıklar">
              {[null, ...activeTopic.subs].map((name) => (
                <button key={name ?? 'hepsi'} type="button" className={selectedSub === name ? 'is-on' : undefined} aria-pressed={selectedSub === name} onClick={() => setSelectedSub(name)}>
                  {name ?? 'Hepsi'}<i>{name ? activeTopic.items.filter((c) => c.subName === name).length : activeTopic.items.length}</i>
                </button>
              ))}
            </div>
          ) : null}
          <div className="tp-knowledge-section-title">
            <strong>{needle ? 'Arama sonuçları' : selectedSub ?? 'Tüm kartlar'}</strong>
            <span>{shownCards.length} kart</span>
          </div>

          <div className="tp-kg-cards">
            {shownCards.map((card) => {
              const mine = matchesFieldCrop(card, normalizedFieldCrops);
              return (
                <button key={card.id} type="button" className="tp-kg-card" onClick={() => setSelectedCard(card)}>
                  <img src={card.cover} alt="" loading="lazy" draggable={false}
                    onError={(event) => { if (event.currentTarget.src !== new URL(card.topicCover, location.href).href) event.currentTarget.src = card.topicCover; }} />
                  <div>
                    <small>{needle ? card.topicName : card.subName}{mine ? <em>Senin ürünün</em> : null}</small>
                    <strong>{card.title}</strong>
                    <p>{card.summary}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {!loading && !cards.length ? (
        <div className="tp-knowledge-empty">
          <strong>Henüz yayınlanmış bilgi kartı yok.</strong>
          <p>Admin onayladıkça kartlar burada görünür.</p>
        </div>
      ) : null}

      {!loading && cardListMode && !shownCards.length ? (
        <div className="tp-knowledge-empty">
          <strong>Bu seçimde kart bulunamadı.</strong>
          <p>Başka bir konu seç veya aramayı değiştir.</p>
        </div>
      ) : null}

      {selectedCard ? (
        <div className="tp-knowledge-detail-layer" role="presentation" onMouseDown={closeDetail}>
          <article
            className="tp-knowledge-detail-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={selectedCard.title}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="tp-knowledge-detail-sheet__head">
              <div>
                <span>{selectedCard.topicName} · {selectedCard.subName}</span>
                <small>Admin onaylı bilgi kartı</small>
              </div>
              <button type="button" onClick={closeDetail} aria-label="Kapat">
                <X size={18} />
              </button>
            </div>

            <img className="tp-kg-cover" src={selectedCard.cover} alt="" />
            <h2>{selectedCard.title}</h2>
            {selectedCard.summary ? (
              <p className="tp-knowledge-detail-sheet__summary">{selectedCard.summary}</p>
            ) : null}

            {selectedCard.images.length ? (
              <div className="tp-knowledge-detail-gallery" aria-label="Konu ile ilgili onaylı görseller">
                {selectedCard.images.slice(0, 4).map((image) => (
                  image.public_url ? (
                    <figure key={image.id}>
                      <img src={image.public_url} alt={image.caption || selectedCard.title} loading="lazy"/>
                      {image.caption ? <figcaption>{image.caption}</figcaption> : null}
                    </figure>
                  ) : null
                ))}
              </div>
            ) : null}
            {!selectedCard.guideCard && selectedCard.fullBody && selectedCard.fullBody !== selectedCard.summary ? (
              <div className="tp-knowledge-detail-sheet__full-body">
                {selectedCard.fullBody}
              </div>
            ) : null}

            {selectedCard.guideCard ? (
              <>
                <section>
                  <strong>Bilmen gerekenler</strong>
                  <ul>
                    {(selectedCard.guideCard.points ?? []).map((point, index) => (
                      <li key={selectedCard.id + ':point:' + index}>{point}</li>
                    ))}
                  </ul>
                </section>
                <section className="tp-knowledge-detail-practical">
                  <strong>Çiftçi için pratik öneri</strong>
                  <p>{selectedCard.guideCard.practice}</p>
                </section>
                <section className="tp-knowledge-detail-warning">
                  <strong>Dikkat</strong>
                  <p>{selectedCard.guideCard.caution}</p>
                </section>
                <section className="tp-knowledge-detail-source">
                  <strong>Kaynak önerisi</strong>
                  <p>{selectedCard.sourceName}{selectedCard.sourceDetail ? ' · ' + selectedCard.sourceDetail : ''}</p>
                  {selectedCard.sourceReason ? <p>{selectedCard.sourceReason}</p> : null}
                </section>
              </>
            ) : null}

            {!selectedCard.guideCard && selectedCard.highlights.length ? (
              <section>
                <strong>Önemli noktalar</strong>
                <ul>
                  {selectedCard.highlights.map((item, index) => (
                    <li key={`${selectedCard.id}:highlight:${index}`}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {!selectedCard.guideCard && selectedCard.details.length ? (
              <section>
                <strong>Biraz daha detay</strong>
                <ul>
                  {selectedCard.details.map((item, index) => (
                    <li key={`${selectedCard.id}:detail:${index}`}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {selectedCard.crops.length ? (
              <div className="tp-knowledge-detail-crops">
                {selectedCard.crops.slice(0, 6).map((crop) => <span key={crop}>{crop}</span>)}
              </div>
            ) : null}

            <footer>
              <span>Kaynak: {selectedCard.sourceName}</span>
              {selectedCard.sourceUrl ? (
                <a href={selectedCard.sourceUrl} target="_blank" rel="noreferrer">
                  Kaynağı aç <ExternalLink size={13} />
                </a>
              ) : null}
            </footer>
          </article>
        </div>
      ) : null}
    </section>
  );
}
