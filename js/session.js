// Oturum yönetimi (W1.2): Supabase Auth girişi/çıkışı, şifre belirleme, boşta kalınca ekran kilidi.
// Token YALNIZCA bellekte (state.token) tutulur. localStorage/sessionStorage'a token, e-posta, ad veya yetki yazılmaz.
// Sayfa yenilenince oturum yoktur: yeniden giriş istenir (GB 3.3, bilinçli).
//
// Dışa açılanlar:
//   login(email, password)         Auth + gym_staff_context; oturumu kurar. Hata: ApiError (authMessage ile metne çevrilir)
//   completePasswordChange(pw)     Auth şifre güncelle + gym_password_changed + bağlamı yeniden yükle
//   signOut({ discard })           sunucu oturumunu kapatır, belleği temizler, giriş sayfasına döner
//   lockNow()                      ekranı hemen kilitler
//   initSession()                  js/app.js başlangıçta bir kez çağırır
//   authMessage(error)             Auth/RPC hatası için sade Türkçe metin
import { api, ApiError } from './api/client.js';
import { state, setSession, clearSession, subscribe, isSignedIn } from './state.js';
import { rerender } from './router.js';
import { applyStoredBranch } from './ui/branch-switcher.js';
import { showLock, hideLock, isLocked } from './ui/lock-screen.js';

const TIMEOUT_MS = 30000;
const DEFAULT_LOCK_MINUTES = 10;

/* ---------- Supabase Auth çağrıları ---------- */

const AUTH_MESSAGES = {
    invalid_credentials: 'E-posta veya şifre hatalı.',
    email_not_confirmed: 'Hesabınız henüz etkin değil. Yöneticinizle görüşün.',
    user_banned: 'Hesabınız devre dışı bırakılmış. Yöneticinizle görüşün.',
    over_request_rate_limit: 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
    over_email_send_rate_limit: 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
    weak_password: 'Şifre yeterince güçlü değil. En az 10 karakter kullanın ve kolay tahmin edilen bir şifre seçmeyin.',
    same_password: 'Yeni şifre eskisinden farklı olmalı.',
};

export const authMessage = error => AUTH_MESSAGES[error?.code] ?? error?.userMessage ?? 'Bir sorun oluştu. Biraz sonra tekrar deneyin.';

/** Supabase Auth hata gövdesi: { code, error_code, msg } -> ApiError */
function mapAuthError(status, body) {
    const code = typeof body?.error_code === 'string' ? body.error_code : (typeof body?.error === 'string' ? body.error : '');
    let kind = 'server';
    let fields = {};
    if (code === 'invalid_credentials' || (status === 400 && !code)) kind = 'credentials';
    else if (code === 'email_not_confirmed' || code === 'user_banned') kind = 'account';
    else if (status === 429) kind = 'ratelimit';
    else if (status === 422) {
        kind = 'validation';
        fields = { password: AUTH_MESSAGES[code] ?? AUTH_MESSAGES.weak_password };
    } else if (status === 401 || status === 403) kind = 'session';
    return new ApiError({ status, code: status === 400 && !code ? 'invalid_credentials' : code, details: typeof body?.msg === 'string' ? body.msg : null, kind, fields });
}

async function authCall(path, { method = 'POST', body, token } = {}) {
    const config = state.config;
    if (!config?.configured) throw new ApiError({ kind: 'server', code: 'not_configured', details: 'Bağlantı ayarı yok' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
        response = await fetch(config.url + path, {
            method,
            redirect: 'error',
            signal: controller.signal,
            headers: {
                apikey: config.key,
                'Content-Type': 'application/json',
                ...(token && { Authorization: `Bearer ${token}` }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch (error) {
        throw new ApiError({ kind: 'network', code: 'network_error', details: String(error?.message ?? error) });
    } finally {
        clearTimeout(timer);
    }
    const text = await response.text().catch(() => '');
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* gövde JSON değil */ }
    if (!response.ok) throw mapAuthError(response.status, json);
    return json;
}

const passwordGrant = (email, password) => authCall('/auth/v1/token?grant_type=password', { body: { email, password } });

/** Sunucudaki oturumu kapatır (yalnızca bu cihaz). Başarısızsa false döner, fırlatmaz. */
async function serverLogout(token) {
    if (!token || state.mock) return true;
    try { await authCall('/auth/v1/logout?scope=local', { token }); return true; } catch { return false; }
}

const loadMock = () => import('./api/mock.js');

/* ---------- Giriş ---------- */

let authPasswordSet = false;   // şifre Auth'ta güncellendi ama gym_password_changed başarısız olduysa yeniden denemede Auth'a tekrar gidilmez

/** E-posta + şifre ile girer. Başarılıysa oturum kurulur ve bağlam döner. */
export async function login(email, password) {
    const result = await passwordGrant(email, password);
    const token = result?.access_token;
    if (!token) throw new ApiError({ kind: 'server', code: 'no_token' });
    state.token = token;
    let context;
    try {
        context = await api.rpc('gym_staff_context');
        if (!context?.is_owner && !(context?.assignments ?? []).length) {
            throw new ApiError({ status: 403, code: 'no_active_assignment', kind: 'account' });
        }
    } catch (error) {
        state.token = null;
        await serverLogout(token);
        throw error;
    }
    authPasswordSet = false;
    applyStoredBranch(context);
    setSession(context, token);
    return context;
}

/** Geçici şifreyi değiştirir: Auth (PUT /auth/v1/user) -> gym_password_changed -> bağlamı yeniden yükle. */
export async function completePasswordChange(password) {
    if (!authPasswordSet) {
        if (state.mock) await (await loadMock()).setPassword(password);
        else {
            try {
                await authCall('/auth/v1/user', { method: 'PUT', token: state.token, body: { password } });
            } catch (error) {
                if (error.kind === 'session') await state.actions.endSession?.(error);
                throw error;
            }
        }
        authPasswordSet = true;
    }
    await api.rpc('gym_password_changed');
    const context = await api.rpc('gym_staff_context');
    authPasswordSet = false;
    setSession(context, state.token);
    return context;
}

/* ---------- Çıkış ---------- */

function goToLogin() {
    document.getElementById('main')?.replaceChildren();   // arkada kalan sayfa verisi hemen görünmez olsun
    if (location.hash === state.loginPath) return rerender();
    location.hash = state.loginPath;
    return undefined;
}

/**
 * Sunucudaki oturumu kapatır, belleği (oturum, token, kaydedilmemiş form kaydı) temizler ve giriş sayfasına döner.
 * Kaydedilmemiş form uyarısı çağıranın işidir (confirmLeave); burada form her hâlükârda atılır.
 * @returns {Promise<boolean>} sunucu oturumu kapatılabildi mi
 */
export async function signOut() {
    const token = state.token;
    stopWatch();
    clearSession();
    authPasswordSet = false;
    const pending = serverLogout(token);   // bellek temizlendikten sonra, beklemeden devam
    const navigation = goToLogin();
    hideLock();
    await navigation;
    return pending;
}

/* ---------- Ekran kilidi ---------- */

let watching = false;
let delayMs = 0;
let lastActivity = 0;
let timer = 0;
let watchKey = '';
let loadId = 0;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
const onActivity = () => { lastActivity = Date.now(); };

function check() {
    clearTimeout(timer);
    if (!watching) return;
    const idle = Date.now() - lastActivity;
    if (idle >= delayMs) lockNow();
    else timer = setTimeout(check, delayMs - idle + 25);
}
const onVisible = () => { if (document.visibilityState === 'visible') check(); };

function startWatch(ms) {
    stopWatch();
    delayMs = ms;
    lastActivity = Date.now();
    watching = true;
    for (const type of ACTIVITY_EVENTS) document.addEventListener(type, onActivity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisible);
    timer = setTimeout(check, delayMs);
}

function stopWatch() {
    watching = false;
    clearTimeout(timer);
    for (const type of ACTIVITY_EVENTS) document.removeEventListener(type, onActivity, { capture: true });
    document.removeEventListener('visibilitychange', onVisible);
}

/** Aynı kişinin şifresini sunucuda doğrular (Auth password grant). Başarıda token yenilenir, eskisi sunucuda kapatılır. */
async function verifyPassword(password) {
    const email = state.session?.user?.email;
    if (state.mock) {
        await (await loadMock()).verifyPassword(email, password);
        return;
    }
    const result = await passwordGrant(email, password);
    const fresh = result?.access_token;
    if (!fresh) throw new ApiError({ kind: 'server', code: 'no_token' });
    const old = state.token;
    state.token = fresh;
    void serverLogout(old);
}

export function lockNow() {
    if (!isSignedIn() || state.session.user.must_change_password || isLocked()) return;
    stopWatch();
    showLock({
        userName: state.session.user.name,
        verify: verifyPassword,
        describeError: authMessage,
        onUnlocked: () => startWatch(delayMs),
        onSwitchUser: () => signOut(),
        hint: state.mock ? 'Sahte mod: şifre mock123456' : null,
    });
}

async function lockDelay() {
    if (state.mock) {
        const seconds = (await loadMock()).lockSeconds;
        if (seconds) return seconds * 1000;
    }
    let minutes = state.session?.lock_timeout_minutes;
    try {
        const settings = await api.rpc('gym_business_settings');
        if (settings?.lock_timeout_minutes) minutes = settings.lock_timeout_minutes;
    } catch { /* ayar okunamazsa varsayılan süre */ }
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_LOCK_MINUTES) * 60000;
}

/** Oturum açılınca (şifre belirleme gerekmiyorsa) kilit süresini okuyup boşta kalma izlemesini başlatır. */
async function onSessionChange() {
    const user = state.session?.user;
    const key = user && !user.must_change_password ? user.id : '';
    if (key === watchKey) return;
    watchKey = key;
    loadId += 1;
    const mine = loadId;
    if (!key) {
        stopWatch();
        hideLock();
        return;
    }
    const ms = await lockDelay();
    if (mine !== loadId || !isSignedIn()) return;
    startWatch(ms);
}

export function initSession() {
    subscribe(reason => { if (reason === 'session') void onSessionChange(); });
}
