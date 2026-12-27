import {
  useEffect,
  useState,
  type CSSProperties,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';

import type { Screen } from '../../types';
import { Button, Card } from '../../ui';
import PusulaMark from '../../ui/brand/PusulaMark';
import { supabase } from '../../supabaseClient';
import {
  isNativeOAuthAvailable,
  startNativeOAuth,
} from '../../mobile/nativeAuth';
import {
  fetchSocialAuthAvailability,
  socialAuthProviderLabel,
  type SocialAuthAvailability,
  type SocialAuthProvider,
} from '../../features/auth/services/authProviderAvailability.service';
import basak from '../../assets/giris/basak.webp';
import drone from '../../assets/giris/drone.webp';
import badem from '../../assets/giris/badem.webp';
import './Auth.css';

type AuthScreensProps = {
  look?: LoginLook;
  screen: Screen;
  setScreen: Dispatch<SetStateAction<Screen>>;
  cmsRuntimeCss: string;
  email: string;
  setEmail: Dispatch<SetStateAction<string>>;
  username: string;
  setUsername: Dispatch<SetStateAction<string>>;
  password: string;
  setPassword: Dispatch<SetStateAction<string>>;
  authLoading: boolean;
  authMessage: string;
  setAuthMessage: Dispatch<SetStateAction<string>>;
  verificationEmail: string;
  handleEmailRegister: (
    e: FormEvent<HTMLFormElement>,
  ) => void | Promise<void>;
  handleEmailLogin: (
    e: FormEvent<HTMLFormElement>,
  ) => void | Promise<void>;
};

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 19C6.5 15.8 8.8 14 12 14C15.2 14 17.5 15.8 18.5 19" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="10" width="14" height="10" rx="2.3" />
      <path d="M8 10V7.4C8 5.2 9.8 3.5 12 3.5C14.2 3.5 16 5.2 16 7.4V10" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4.5 7L12 12.5L19.5 7" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.04H12v3.86h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.33 2.98-7.34Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.24-2.5c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.05v2.58A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.39 13.9A6 6 0 0 1 6.08 12c0-.66.11-1.3.31-1.9V7.52H3.05A10 10 0 0 0 2 12c0 1.61.39 3.14 1.05 4.48l3.34-2.58Z" />
      <path fill="#EA4335" d="M12 5.97c1.47 0 2.78.5 3.82 1.49l2.87-2.87C16.96 2.98 14.7 2 12 2a10 10 0 0 0-8.95 5.52l3.34 2.58C7.18 7.73 9.39 5.97 12 5.97Z" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16.7 12.7c0-2.38 1.95-3.52 2.04-3.58a4.37 4.37 0 0 0-3.44-1.86c-1.46-.15-2.86.86-3.6.86-.75 0-1.9-.84-3.12-.82a4.6 4.6 0 0 0-3.9 2.37c-1.66 2.88-.42 7.13 1.2 9.46.8 1.14 1.73 2.42 2.97 2.37 1.2-.05 1.65-.77 3.1-.77 1.44 0 1.84.77 3.1.75 1.28-.02 2.1-1.15 2.88-2.3.91-1.33 1.29-2.62 1.31-2.69-.03-.01-2.54-.98-2.54-3.77Zm-2.36-6.98c.65-.79 1.09-1.89.97-2.98-.94.04-2.08.63-2.75 1.42-.6.7-1.13 1.82-.99 2.89 1.05.08 2.12-.54 2.77-1.33Z"
      />
    </svg>
  );
}

function EyeIcon({ off = false }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.8 12C4.9 8.8 7.9 7 12 7C16.1 7 19.1 8.8 21.2 12C19.1 15.2 16.1 17 12 17C7.9 17 4.9 15.2 2.8 12Z" />
      <circle cx="12" cy="12" r="2.6" />
      {off && <path d="M4 4L20 20" />}
    </svg>
  );
}

/** Giriş ekranının üç görünümü. Kullanılan tek satırdan seçilir. */
export type LoginLook = 'basak' | 'drone' | 'badem';
export const LOGIN_LOOK: LoginLook = 'basak';
const LOOKS: Record<LoginLook, { photo: string; title: string; text: string }> = {
  basak: { photo: basak, title: 'Hoş geldin', text: 'Tarlana birlikte bakalım. Zamanı gelince ben haber veririm.' },
  drone: { photo: drone, title: 'Tarlan elinin altında', text: 'Uydudan izlerim, zamanı gelince haber veririm.' },
  badem: { photo: badem, title: 'Merhaba', text: 'Bugün tarlada ne var, gel birlikte bakalım.' },
};

/** Sunucunun İngilizce hata metinleri çiftçiye Türkçe gösterilir. */
export function friendlyAuthMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'E-posta ya da şifre yanlış. Bir daha dener misin?';
  if (/email not confirmed/i.test(message)) return 'E-postanı henüz onaylamamışsın. Gelen kutundaki bağlantıya dokun, sonra tekrar gir.';
  if (/already registered|already been registered/i.test(message)) return 'Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.';
  if (/password should|weak password/i.test(message)) return 'Şifren en az 8 karakter olsun.';
  if (/rate limit|too many|only request this after/i.test(message)) return 'Çok sık denedin. Birkaç dakika sonra tekrar dene.';
  if (/failed to fetch|load failed|network/i.test(message)) return 'İnternete ulaşamadım. Bağlantını kontrol edip tekrar dene.';
  if (/invalid.*email|email.*invalid/i.test(message)) return 'E-posta adresini kontrol et.';
  return message;
}

function BrandHeader({ title, text }: { title: string; text: string }) {
  return (
    <header className="tp-warm-brand">
      <div className="tp-warm-logo" aria-label="TarlaPusula">
        <PusulaMark size={46} animated label="" />
        <span>Tarla<b>Pusula</b></span>
      </div>
      <h1>{title}</h1>
      <p>{text}</p>
    </header>
  );
}

export default function AuthScreens({
  look = LOGIN_LOOK,
  screen,
  setScreen,
  cmsRuntimeCss,
  email,
  setEmail,
  username,
  setUsername,
  password,
  setPassword,
  authLoading,
  authMessage,
  setAuthMessage,
  verificationEmail,
  handleEmailRegister,
  handleEmailLogin,
}: AuthScreensProps) {
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [resendNote, setResendNote] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<'email' | 'code' | 'password' | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryPasswordConfirm, setRecoveryPasswordConfirm] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<SocialAuthProvider | null>(null);
  const [socialAvailability, setSocialAvailability] = useState<SocialAuthAvailability | null>(null);
  const [socialStatusError, setSocialStatusError] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryComplete, setRecoveryComplete] = useState(false);

  useEffect(() => {
    let alive = true;
    let activeRequest: AbortController | null = null;

    const checkProviders = () => {
      activeRequest?.abort();
      const controller = new AbortController();
      activeRequest = controller;
      void fetchSocialAuthAvailability({ force: true, signal: controller.signal })
        .then((availability) => {
          if (!alive || controller.signal.aborted) return;
          setSocialAvailability(availability);
          setSocialStatusError(false);
        })
        .catch(() => {
          if (!alive || controller.signal.aborted) return;
          setSocialAvailability(null);
          setSocialStatusError(true);
        });
    };

    // Refresh on return from browser/Settings. A provider only becomes
    // selectable after Supabase confirms that it is really enabled.
    const checkOnFocus = () => {
      if (!document.hidden) checkProviders();
    };

    checkProviders();
    window.addEventListener('focus', checkOnFocus);
    document.addEventListener('visibilitychange', checkOnFocus);

    return () => {
      alive = false;
      activeRequest?.abort();
      window.removeEventListener('focus', checkOnFocus);
      document.removeEventListener('visibilitychange', checkOnFocus);
    };
  }, []);

  useEffect(() => {
    // Surface failures received after Safari / the native OAuth browser
    // returns to the app instead of silently dropping the error.
    const onNativeAuthError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      setSocialLoading(null);
      setAuthMessage(message || 'Sosyal giriş tamamlanamadı. Tekrar deneyebilirsin.');
    };
    window.addEventListener('tp:native-auth-error', onNativeAuthError);
    return () => window.removeEventListener('tp:native-auth-error', onNativeAuthError);
  }, [setAuthMessage]);

  const [rememberSession, setRememberSession] = useState(() => {
    try {
      return window.localStorage.getItem('tp_remember_session') !== 'false';
    } catch {
      return true;
    }
  });

  const visibleScreen =
    screen === 'welcome' || screen === 'login' ? 'emailLogin' : screen;

  const openLogin = () => {
    setAuthMessage('');
    setEmailOpen(false);
    setScreen('emailLogin');
  };

  const openRegister = () => {
    setAuthMessage('');
    setScreen('emailRegister');
  };

  const openPasswordRecovery = () => {
    setAuthMessage('');
    setRecoveryMessage('');
    setRecoveryEmail(email.trim().toLowerCase());
    setRecoveryCode('');
    setRecoveryPassword('');
    setRecoveryPasswordConfirm('');
    setRecoveryComplete(false);
    setRecoveryStep('email');
  };

  const closePasswordRecovery = async () => {
    if (recoveryStep === 'password') {
      await supabase.auth.signOut();
    }
    setRecoveryStep(null);
    setRecoveryMessage('');
    setRecoveryCode('');
    setRecoveryPassword('');
    setRecoveryPasswordConfirm('');
  };

  const sendRecoveryCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanEmail = recoveryEmail.trim().toLowerCase();

    if (!cleanEmail) {
      setRecoveryMessage('E-posta adresini gir.');
      return;
    }

    setRecoveryLoading(true);
    setRecoveryMessage('');

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) throw error;

      setRecoveryEmail(cleanEmail);
      setRecoveryStep('code');
    } catch (error) {
      console.error('Şifre kurtarma kodu gönderilemedi:', error);
      setRecoveryMessage('Kod gönderilemedi. E-posta adresini kontrol edip tekrar dene.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const verifyRecoveryCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanCode = recoveryCode.replace(/\D/g, '').slice(0, 6);

    if (cleanCode.length !== 6) {
      setRecoveryMessage('E-postana gelen 6 haneli kodu gir.');
      return;
    }

    setRecoveryLoading(true);
    setRecoveryMessage('');

    try {
      const { error } = await supabase.auth.verifyOtp({
        email: recoveryEmail,
        token: cleanCode,
        type: 'recovery',
      });
      if (error) throw error;

      setRecoveryStep('password');
    } catch (error) {
      console.error('Şifre kurtarma kodu doğrulanamadı:', error);
      setRecoveryMessage('Kod hatalı veya süresi dolmuş. Tekrar kontrol et.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const saveRecoveredPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (recoveryPassword.length < 8) {
      setRecoveryMessage('Yeni şifre en az 8 karakter olmalı.');
      return;
    }

    if (recoveryPassword !== recoveryPasswordConfirm) {
      setRecoveryMessage('Yeni şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setRecoveryLoading(true);
    setRecoveryMessage('');

    try {
      const { error } = await supabase.auth.updateUser({
        password: recoveryPassword,
      });
      if (error) throw error;

      await supabase.auth.signOut();
      setEmail(recoveryEmail);
      setPassword('');
      setRecoveryStep(null);
      setRecoveryCode('');
      setRecoveryPassword('');
      setRecoveryPasswordConfirm('');
      setRecoveryComplete(true);
      setEmailOpen(true);
    } catch (error) {
      console.error('Yeni şifre kaydedilemedi:', error);
      setRecoveryMessage('Yeni şifre kaydedilemedi. Tekrar dene.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleSocialLogin = async (provider: SocialAuthProvider) => {
    setAuthMessage('');

    // Facebook Login is unpublished on Meta. Hide the option and prevent
    // initiating a broken OAuth flow even if Supabase still reports enabled.
    // Preserve the underlying provider data for existing account identities.
    if (provider === 'facebook') {
      setAuthMessage('Facebook ile giriş şu anda kullanılamıyor. Lütfen başka bir giriş yöntemi kullan.');
      return;
    }

    if (!socialAvailability) {
      setAuthMessage(socialStatusError ? 'Sosyal giriş seçenekleri kontrol edilemedi. Bağlantını kontrol edip tekrar dene.' : 'Giriş seçenekleri kontrol ediliyor. Birkaç saniye sonra tekrar dene.');
      return;
    }

    if (!socialAvailability[provider]) {
      setAuthMessage(
        `${socialAuthProviderLabel(provider)} ile giriş henüz etkin değil.`,
      );
      return;
    }

    setSocialLoading(provider);

    try {
      if (isNativeOAuthAvailable()) {
        await startNativeOAuth(provider);
        setSocialLoading(null);
        return;
      }

      const redirectTo = `${window.location.origin}/`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });

      if (error) throw error;
    } catch (error) {
      console.error(`${provider} ile giriş başlatılamadı:`, error);
      setSocialLoading(null);
      setAuthMessage(
        provider === 'google'
          ? 'Google ile giriş şu anda başlatılamadı.'
          : 'Apple ile giriş şu anda başlatılamadı.',
      );
    }
  };

  const resendVerification = async () => {
    setResendNote('Gönderiyorum…');
    const { error } = await supabase.auth.resend({ type: 'signup', email: verificationEmail || email.trim().toLowerCase() });
    setResendNote(error ? friendlyAuthMessage(error.message) : 'Tekrar gönderdim. Gelen kutuna ve spam klasörüne bak.');
  };

  const socialButtons = (
    <div className="tp-warm-social" aria-label="Hızlı giriş">
      {(['google', 'apple'] as const).filter((provider) => socialAvailability?.[provider] !== false).map((provider) => (
        <button key={provider} type="button" className={`is-${provider}`} disabled={socialLoading !== null} onClick={() => void handleSocialLogin(provider)}>
          {provider === 'google' ? <GoogleIcon /> : <AppleIcon />}
          {socialLoading === provider ? 'Açılıyor…' : `${socialAuthProviderLabel(provider)} ile devam et`}
        </button>
      ))}
    </div>
  );
  const messageBox = authMessage ? <div className="tp-authv2-message" role="alert">{friendlyAuthMessage(authMessage)}</div> : null;

  const onSubmitLogin = (e: FormEvent<HTMLFormElement>) => {
    try {
      window.localStorage.setItem(
        'tp_remember_session',
        rememberSession ? 'true' : 'false',
      );
    } catch {
      // localStorage kullanılamıyorsa Supabase oturumu normal şekilde devam eder.
    }

    handleEmailLogin(e);
  };

  if (visibleScreen === 'emailLogin') {
    return (
      <>
        <style>{cmsRuntimeCss}</style>

        <main className={`tp-authv2 tp-warm is-${look}`} style={{ '--tp-warm-photo': `url(${LOOKS[look].photo})` } as CSSProperties}>
          {look === 'drone' ? <svg className="tp-warm-parcel" viewBox="0 0 1000 1500" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M352 692 803 706 803 1212 350 1200 347 1000 372 880Z" /></svg> : null}
          <div className="tp-authv2-inner">
            <BrandHeader title={LOOKS[look].title} text={LOOKS[look].text} />

            <Card className="tp-authv2-panel">
              {!emailOpen ? (
                <>
                  {socialButtons}
                  {messageBox}
                  <button type="button" className="tp-warm-mail" onClick={() => { setAuthMessage(''); setEmailOpen(true); }}><MailIcon /> E-posta ile gir</button>
                  <p className="tp-warm-note">İlk kez mi geldin? Google ya da Apple’a dokunman yeter, hesabın kendiliğinden açılır.</p>
                </>
              ) : (
              <>
              <div className="tp-warm-back"><button type="button" onClick={() => { setAuthMessage(''); setEmailOpen(false); }} aria-label="Geri">‹</button><h2>E-posta ile gir</h2></div>

              {recoveryComplete && (
                <div className="tp-authv2-success">
                  Şifren yenilendi. Yeni şifrenle giriş yapabilirsin.
                </div>
              )}

              <form onSubmit={onSubmitLogin}>
                <div className="tp-authv2-group">
                  <label htmlFor="tp-login-email">E-posta</label>
                  <div className="tp-authv2-input">
                    <span className="tp-authv2-input-icon"><UserIcon /></span>
                    <input
                      id="tp-login-email"
                      type="email"
                      value={email}
                      placeholder="ornek@mail.com"
                      autoComplete="email"
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setAuthMessage('');
                      }}
                    />
                  </div>
                </div>

                <div className="tp-authv2-group">
                  <label htmlFor="tp-login-password">Şifre</label>
                  <div className="tp-authv2-input">
                    <span className="tp-authv2-input-icon"><LockIcon /></span>
                    <input
                      id="tp-login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      value={password}
                      placeholder="Şifre"
                      autoComplete="current-password"
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setAuthMessage('');
                      }}
                    />
                    <button
                      type="button"
                      className="tp-authv2-eye"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      <EyeIcon off={showLoginPassword} />
                    </button>
                  </div>
                </div>

                <div className="tp-authv2-forgot-row">
                  <button
                    type="button"
                    className="tp-authv2-forgot"
                    onClick={openPasswordRecovery}
                  >
                    Şifremi unuttum
                  </button>
                </div>

                <label className="tp-authv2-remember">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRememberSession(checked);

                      try {
                        window.localStorage.setItem(
                          'tp_remember_session',
                          checked ? 'true' : 'false',
                        );
                      } catch {
                        // Tercih bu tarayıcıda saklanamıyorsa yalnızca mevcut ekranda uygulanır.
                      }
                    }}
                  />
                  <span className="tp-authv2-checkmark" aria-hidden="true">
                    <svg viewBox="0 0 18 18">
                      <path d="M4.2 9.4 7.2 12.3 13.8 5.7" />
                    </svg>
                  </span>
                  <span className="tp-authv2-remember-copy">
                    <strong>Oturumumu açık tut</strong>
                    <small>Bu cihazda tekrar giriş isteme</small>
                  </span>
                </label>

                {messageBox}

                <Button
                  type="submit"
                  size="lg"
                  block
                  className="tp-authv2-primary"
                  disabled={authLoading}
                >
                  {authLoading ? 'Giriyorum…' : 'Giriş yap'}
                </Button>
              </form>

              </>
              )}

              <div className="tp-authv2-footer">
                <span>E-postayla hesap açmak için</span>
                <Button type="button" variant="secondary" size="sm" onClick={openRegister}>
                  Üye ol
                </Button>
              </div>
            </Card>

            {recoveryStep && (
              <div className="tp-authv2-recovery-overlay" role="presentation">
                <section
                  className="tp-authv2-recovery-sheet"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Şifre yenileme"
                >
                  <button
                    type="button"
                    className="tp-authv2-recovery-close"
                    onClick={() => void closePasswordRecovery()}
                    aria-label="Şifre yenilemeyi kapat"
                  >
                    ×
                  </button>

                  <h2>
                    {recoveryStep === 'email'
                      ? 'Şifreni Yenile'
                      : recoveryStep === 'code'
                        ? 'Kodu Gir'
                        : 'Yeni Şifre Oluştur'}
                  </h2>

                  {recoveryStep === 'email' && (
                    <form onSubmit={sendRecoveryCode}>
                      <p className="tp-authv2-recovery-copy">
                        Hesabındaki e-posta adresini gir. Şifre yenileme kodunu bu adrese göndereceğiz.
                      </p>

                      <div className="tp-authv2-group">
                        <label htmlFor="tp-recovery-email">E-posta</label>
                        <div className="tp-authv2-input">
                          <span className="tp-authv2-input-icon"><MailIcon /></span>
                          <input
                            id="tp-recovery-email"
                            type="email"
                            value={recoveryEmail}
                            placeholder="ornek@mail.com"
                            autoComplete="email"
                            onChange={(e) => {
                              setRecoveryEmail(e.target.value);
                              setRecoveryMessage('');
                            }}
                            required
                          />
                        </div>
                      </div>

                      {recoveryMessage && <div className="tp-authv2-message">{recoveryMessage}</div>}

                      <Button type="submit" size="lg" block className="tp-authv2-primary" disabled={recoveryLoading}>
                        {recoveryLoading ? 'Kod Gönderiliyor...' : 'Kodu Gönder'}
                      </Button>
                    </form>
                  )}

                  {recoveryStep === 'code' && (
                    <form onSubmit={verifyRecoveryCode}>
                      <p className="tp-authv2-recovery-copy">
                        <strong>{recoveryEmail}</strong> adresine gelen 6 haneli kodu gir.
                      </p>

                      <div className="tp-authv2-group">
                        <label htmlFor="tp-recovery-code">Doğrulama Kodu</label>
                        <div className="tp-authv2-input tp-authv2-code-input">
                          <input
                            id="tp-recovery-code"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={6}
                            value={recoveryCode}
                            placeholder="000000"
                            autoComplete="one-time-code"
                            onChange={(e) => {
                              setRecoveryCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                              setRecoveryMessage('');
                            }}
                            required
                          />
                        </div>
                      </div>

                      {recoveryMessage && <div className="tp-authv2-message">{recoveryMessage}</div>}

                      <Button type="submit" size="lg" block className="tp-authv2-primary" disabled={recoveryLoading}>
                        {recoveryLoading ? 'Kod Kontrol Ediliyor...' : 'Kodu Doğrula'}
                      </Button>

                      <button
                        type="button"
                        className="tp-authv2-recovery-secondary"
                        onClick={() => {
                          setRecoveryCode('');
                          setRecoveryMessage('');
                          setRecoveryStep('email');
                        }}
                      >
                        Kodu tekrar gönder
                      </button>
                    </form>
                  )}

                  {recoveryStep === 'password' && (
                    <form onSubmit={saveRecoveredPassword}>
                      <p className="tp-authv2-recovery-copy">
                        Kod doğrulandı. Şimdi hesabın için yeni bir şifre oluştur.
                      </p>

                      <div className="tp-authv2-group">
                        <label htmlFor="tp-recovery-password">Yeni Şifre</label>
                        <div className="tp-authv2-input">
                          <span className="tp-authv2-input-icon"><LockIcon /></span>
                          <input
                            id="tp-recovery-password"
                            type="password"
                            value={recoveryPassword}
                            placeholder="En az 8 karakter"
                            autoComplete="new-password"
                            minLength={8}
                            onChange={(e) => {
                              setRecoveryPassword(e.target.value);
                              setRecoveryMessage('');
                            }}
                            required
                          />
                        </div>
                      </div>

                      <div className="tp-authv2-group">
                        <label htmlFor="tp-recovery-password-confirm">Yeni Şifre Tekrar</label>
                        <div className="tp-authv2-input">
                          <span className="tp-authv2-input-icon"><LockIcon /></span>
                          <input
                            id="tp-recovery-password-confirm"
                            type="password"
                            value={recoveryPasswordConfirm}
                            placeholder="Yeni şifreni tekrar gir"
                            autoComplete="new-password"
                            minLength={8}
                            onChange={(e) => {
                              setRecoveryPasswordConfirm(e.target.value);
                              setRecoveryMessage('');
                            }}
                            required
                          />
                        </div>
                      </div>

                      {recoveryMessage && <div className="tp-authv2-message">{recoveryMessage}</div>}

                      <Button type="submit" size="lg" block className="tp-authv2-primary" disabled={recoveryLoading}>
                        {recoveryLoading ? 'Şifre Kaydediliyor...' : 'Yeni Şifreyi Kaydet'}
                      </Button>
                    </form>
                  )}

                  <button
                    type="button"
                    className="tp-authv2-recovery-back"
                    onClick={() => void closePasswordRecovery()}
                  >
                    Giriş ekranına dön
                  </button>
                </section>
              </div>
            )}

            <p className="tp-warm-free">Ücretsiz. Tarlanı istediğin zaman eklersin.</p>
          </div>
        </main>
      </>
    );
  }

  if (visibleScreen === 'emailRegister') {
    return (
      <>
        <style>{cmsRuntimeCss}</style>

        <main className={`tp-authv2 tp-warm is-${look}`} style={{ '--tp-warm-photo': `url(${LOOKS[look].photo})` } as CSSProperties}>
          {look === 'drone' ? <svg className="tp-warm-parcel" viewBox="0 0 1000 1500" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M352 692 803 706 803 1212 350 1200 347 1000 372 880Z" /></svg> : null}
          <div className="tp-authv2-inner tp-authv2-register-inner">
            <BrandHeader title="Tanışalım" text="Bir dakikanı alır, ücretsizdir." />

            <Card className="tp-authv2-panel tp-authv2-register-panel">
              <div className="tp-warm-back"><button type="button" onClick={openLogin} aria-label="Geri">‹</button><h2>Hesap aç</h2></div>

              <form onSubmit={handleEmailRegister}>
                <div className="tp-authv2-group">
                  <label htmlFor="tp-register-name">Adın</label>
                  <div className="tp-authv2-input">
                    <span className="tp-authv2-input-icon"><UserIcon /></span>
                    <input
                      id="tp-register-name"
                      type="text"
                      value={username}
                      placeholder="Sana nasıl seslenelim?"
                      autoComplete="name"
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setAuthMessage('');
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="tp-authv2-group">
                  <label htmlFor="tp-register-email">E-posta</label>
                  <div className="tp-authv2-input">
                    <span className="tp-authv2-input-icon"><MailIcon /></span>
                    <input
                      id="tp-register-email"
                      type="email"
                      value={email}
                      placeholder="ornek@mail.com"
                      autoComplete="email"
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setAuthMessage('');
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="tp-authv2-group">
                  <label htmlFor="tp-register-password">Şifre</label>
                  <div className="tp-authv2-input">
                    <span className="tp-authv2-input-icon"><LockIcon /></span>
                    <input
                      id="tp-register-password"
                      type={showRegisterPassword ? 'text' : 'password'}
                      value={password}
                      placeholder="En az 8 karakter"
                      autoComplete="new-password"
                      minLength={8}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setAuthMessage('');
                      }}
                      required
                    />
                    <button
                      type="button"
                      className="tp-authv2-eye"
                      onClick={() => setShowRegisterPassword((v) => !v)}
                      aria-label={showRegisterPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      <EyeIcon off={showRegisterPassword} />
                    </button>
                  </div>
                </div>

                {messageBox}

                <Button
                  type="submit"
                  size="lg"
                  block
                  className="tp-authv2-primary tp-authv2-register-primary"
                  disabled={authLoading}
                >
                  {authLoading ? 'Hesabını açıyorum…' : 'Hesabımı aç'}
                </Button>
              </form>

              <div className="tp-authv2-footer">
                <span>Zaten hesabın var mı?</span>
                <Button type="button" variant="secondary" size="sm" onClick={openLogin}>Giriş yap</Button>
              </div>
            </Card>
          </div>
        </main>
      </>
    );
  }

  if (visibleScreen === 'emailVerification') {
    return (
      <>
        <style>{cmsRuntimeCss}</style>

        <main className={`tp-authv2 tp-warm is-${look}`} style={{ '--tp-warm-photo': `url(${LOOKS[look].photo})` } as CSSProperties}>
          {look === 'drone' ? <svg className="tp-warm-parcel" viewBox="0 0 1000 1500" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M352 692 803 706 803 1212 350 1200 347 1000 372 880Z" /></svg> : null}
          <div className="tp-authv2-inner tp-authv2-verification-inner">
            <BrandHeader title="Az kaldı" text="E-postana bir bağlantı gönderdim." />

            <Card className="tp-authv2-panel tp-authv2-verification-panel">
              <div className="tp-authv2-verification-icon"><MailIcon /></div>
              <h2>E-postana bak</h2>
              <p>Gelen bağlantıya dokun, sonra buraya dönüp giriş yap. Göremezsen spam klasörüne de bak.</p>
              <strong>{verificationEmail || email}</strong>

              <Button
                type="button"
                size="lg"
                block
                className="tp-authv2-primary"
                onClick={() => {
                  setPassword('');
                  setAuthMessage('');
                  setEmailOpen(true);
                  setScreen('emailLogin');
                }}
              >
                Onayladım, giriş yap
              </Button>
              <button type="button" className="tp-warm-mail" onClick={() => void resendVerification()}>Bağlantı gelmedi, tekrar gönder</button>
              {resendNote ? <p role="status">{resendNote}</p> : null}
            </Card>
          </div>
        </main>
      </>
    );
  }

  return null;
}
