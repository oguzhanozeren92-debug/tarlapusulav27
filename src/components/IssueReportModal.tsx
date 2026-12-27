import { createPortal } from 'react-dom';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { MAX_MESSAGE, MIN_MESSAGE, buildReportMessage, fitWithin } from './issueReportRules';
import './IssueReportModal.css';

type Props = {
  open: boolean;
  onClose: () => void;
  screen?: string;
};

type Category = 'bug' | 'suggestion' | 'content' | 'other';

const MAX_FILE_SIZE = 6 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function extensionFor(file: File) {
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'jpg';
}

/** Telefon fotoğrafını küçültüp JPG yapar (6 MB sınırı ve HEIC için); açılamıyorsa null. */
async function toUploadable(file: File): Promise<File | null> {
  if (ALLOWED_TYPES.has(file.type) && file.size <= 1024 * 1024) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = fitWithin(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'ekran'}.jpg`, { type: 'image/jpeg' }) : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function IssueReportModal({ open, onClose, screen }: Props) {
  const [category, setCategory] = useState<Category>('bug');
  const [message, setMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!attachment) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(attachment);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment]);

  useEffect(() => {
    if (!open) {
      setNotice('');
      setBusy(false);
    }
  }, [open]);

  const canSubmit = useMemo(
    () => buildReportMessage(message, Boolean(attachment)) !== null && !busy && !preparing,
    [message, attachment, busy, preparing],
  );

  if (!open) return null;

  const pickAttachment = async (file: File | null) => {
    if (!file) return;
    setNotice('');
    setPreparing(true);
    try {
      const ready = await toUploadable(file) ?? (ALLOWED_TYPES.has(file.type) ? file : null);
      if (!ready) { setNotice('Bu görsel açılamadı. Başka bir görsel seç.'); return; }
      if (ready.size > MAX_FILE_SIZE) { setNotice('Görsel çok büyük (en fazla 6 MB). Başka bir görsel seç.'); return; }
      setAttachment(ready);
    } finally {
      setPreparing(false);
    }
  };

  const submit = async () => {
    const cleanMessage = buildReportMessage(message, Boolean(attachment));
    if (cleanMessage === null) {
      setNotice(`En az ${MIN_MESSAGE} karakter yaz ya da ekran görüntüsü ekle.`);
      return;
    }

    setBusy(true);
    setNotice('');
    let uploadedPath = '';

    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error('Hata bildirmek için oturum açık olmalı.');

      const user = auth.user;
      let attachmentMeta: {
        attachment_bucket?: string;
        attachment_path?: string;
        attachment_name?: string;
        attachment_mime_type?: string;
        attachment_size?: number;
      } = {};

      if (attachment) {
        const objectId =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        uploadedPath = `${user.id}/${objectId}.${extensionFor(attachment)}`;

        const { error: uploadError } = await supabase.storage
          .from('issue-report-attachments')
          .upload(uploadedPath, attachment, {
            contentType: attachment.type,
            upsert: false,
          });

        if (uploadError) throw uploadError;

        attachmentMeta = {
          attachment_bucket: 'issue-report-attachments',
          attachment_path: uploadedPath,
          attachment_name: attachment.name,
          attachment_mime_type: attachment.type,
          attachment_size: attachment.size,
        };
      }

      const { error: insertError } = await supabase.from('app_issue_reports').insert({
        user_id: user.id,
        user_email: user.email ?? null,
        category,
        message: cleanMessage,
        screen: String(screen || '').trim() || null,
        page_url: window.location.href,
        user_agent: navigator.userAgent,
        ...attachmentMeta,
      });

      if (insertError) throw insertError;

      setMessage('');
      setAttachment(null);
      setCategory('bug');
      setNotice('Bildirimin admine ulaştı. Teşekkürler.');
      window.dispatchEvent(new CustomEvent('tp:issue-report-submitted'));

      window.setTimeout(() => {
        setNotice('');
        onClose();
      }, 900);
    } catch (error: any) {
      if (uploadedPath) {
        void supabase.storage.from('issue-report-attachments').remove([uploadedPath]);
      }
      setNotice(error?.message || 'Bildirim gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  // Yan menünün animasyonu "fixed" pencereyi menünün içine hapseder; bu yüzden gövdeye taşınır.
  return createPortal(
    <div className="tp-issue-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="tp-issue-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Hata bildir"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <small>TARLAPUSULA DESTEK</small>
            <h3>Hata bildir</h3>
            <p>Ne olduğunu yaz; istersen ekran görüntüsü de ekle.</p>
          </div>
          <button type="button" aria-label="Kapat" onClick={onClose}>×</button>
        </header>

        <label className="tp-issue-field">
          <span>Konu</span>
          <select value={category} onChange={(event) => setCategory(event.target.value as Category)}>
            <option value="bug">Uygulama hatası</option>
            <option value="suggestion">Öneri</option>
            <option value="content">İçerik sorunu</option>
            <option value="other">Diğer</option>
          </select>
        </label>

        <label className="tp-issue-field">
          <span>Mesajın</span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value.slice(0, MAX_MESSAGE))}
            rows={6}
            placeholder="Örn. Tarlalarım ekranında Yeni Tarla Ekle düğmesine basınca ekran boş kalıyor..."
          />
          <small>{!attachment && message.trim().length < MIN_MESSAGE ? `En az ${MIN_MESSAGE} karakter yaz ya da görsel ekle · ` : ''}{message.trim().length}/{MAX_MESSAGE}</small>
        </label>

        <div className="tp-issue-attachment">
          <div>
            <strong>Ekran görüntüsü</strong>
            <span>Fotoğraf ya da ekran görüntüsü; büyükse otomatik küçültülür</span>
          </div>
          <label className="tp-issue-file-button">
            <input
              type="file"
              accept="image/*"
              disabled={busy || preparing}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = '';
                void pickAttachment(file);
              }}
            />
            <span>{preparing ? 'Hazırlanıyor…' : attachment ? 'Görseli değiştir' : 'Ekran resmi ekle'}</span>
          </label>
        </div>

        {previewUrl && (
          <div className="tp-issue-preview">
            <img src={previewUrl} alt="Eklenecek ekran görüntüsü önizlemesi" />
            <button type="button" onClick={() => setAttachment(null)}>Görseli kaldır</button>
          </div>
        )}

        {notice && <div className="tp-issue-notice" role="status" aria-live="polite">{notice}</div>}

        <footer>
          <button type="button" className="ghost" onClick={onClose}>Vazgeç</button>
          <button type="button" className="primary" disabled={!canSubmit} onClick={() => void submit()}>
            {busy ? 'Gönderiliyor…' : 'Admine gönder'}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
