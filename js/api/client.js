// API istemcisi: fetch sarmalayıcı + hata eşleme (API-Sozlesmesi.md bölüm 1.4 / 1.5).
//   const sonuc = await api.rpc('gym_staff_context');            // POST {url}/rest/v1/rpc/<ad>
//   const sonuc = await api.fn('gym_create_staff', { ... });     // POST {url}/functions/v1/<ad>
// Hatalar ApiError olarak fırlar. err.kind şunlardan biridir:
//   'session'    401 veya 403 session_inactive   -> oturum bitti (onSessionEnd tetiklenir)
//   'account'    403 account_disabled / no_active_assignment / temp_password_expired -> mesaj + oturum biter
//   'password'   403 password_change_required    -> şifre belirleme akışı (W1.2)
//   'forbidden'  diğer 403'ler (permission_denied, owner_only, ...) -> yetki yok
//   'notfound'   404                              'conflict' 409 (sürüm çakışması vb.)
//   'validation' 422 (err.fields: { alan: sebep })
//   'network'    bağlantı yok / zaman aşımı       'server' diğer
// err.code sunucudaki makine okunur `message` değeridir; err.details "Ayrıntılar" altında gösterilir.
// Token yalnızca bellekte tutulur (js/state.js); burada getToken() ile okunur.

export class ApiError extends Error {
    constructor({ status = 0, code = '', details = null, kind = 'server', fields = {} }) {
        super(code || kind);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = details;
        this.kind = kind;
        this.fields = fields;
    }
    /** Kullanıcıya gösterilecek sade Türkçe metin. */
    get userMessage() {
        return describeError(this);
    }
}

// API-Sozlesmesi.md 1.5 "Varsayılan Türkçe metin" sütunu.
const MESSAGES = {
    session_inactive: 'Oturum sona erdi. Yeniden giriş yapın.',
    permission_denied: 'Bu işlem için yetkiniz yok. Yöneticinize başvurun.',
    owner_only: 'Bu işlemi yalnızca işletme yöneticisi yapabilir.',
    no_active_assignment: 'Hesabınızın aktif bir görevi yok. Yöneticinizle görüşün.',
    account_disabled: 'Hesabınız devre dışı bırakılmış. Yöneticinizle görüşün.',
    password_change_required: 'Devam etmek için yeni şifrenizi belirleyin.',
    temp_password_expired: 'Geçici şifrenizin süresi doldu. Yöneticinizle görüşün.',
    self_change_forbidden: 'Kendi yetkilerinizi değiştiremezsiniz.',
    cannot_grant: 'Kendinizde olmayan bir yetkiyi veremezsiniz.',
    protected_target: 'Bu kişinin görevini düzenleyemezsiniz.',
    not_found: 'Kayıt bulunamadı.',
    request_id_conflict: 'İşlem tekrarlanamadı. Sayfayı yenileyip yeniden deneyin.',
    assignment_exists: 'Bu kişinin bu şubede zaten bir görevi var.',
    email_in_use_staff: 'Bu e-posta zaten kayıtlı. Mevcut personele görev ekleyin.',
    email_in_use_member: 'Bu e-posta bir üye hesabına ait. Farklı bir e-posta kullanın.',
    validation_failed: 'Girilen bilgileri kontrol edin.',
    invalid_permission: 'Geçersiz yetki seçimi.',
    invalid_title: 'Geçersiz unvan.',
    template_required: 'Bu unvan için yetkileri değiştiremezsiniz.',
    owner_assignment_fixed: 'Owner yetkileri değiştirilemez.',
    invalid_dates: 'Bitiş tarihi başlangıçtan önce olamaz.',
    last_owner: 'Son işletme yöneticisi kaldırılamaz.',
    last_active_branch: 'İşletmenin en az bir aktif şubesi olmalı.',
    branch_required: 'Şube seçin.',
    term_too_short: 'En az 2 karakter girin.',
    weak_password: 'Şifre yeterince güçlü değil.',
    password_not_changed: 'Şifreniz henüz değiştirilmedi.',
};

const KIND_FALLBACK = {
    session: 'Oturum sona erdi. Yeniden giriş yapın.',
    account: 'Hesabınızla ilgili bir sorun var. Yöneticinizle görüşün.',
    password: MESSAGES.password_change_required,
    forbidden: MESSAGES.permission_denied,
    notfound: MESSAGES.not_found,
    conflict: 'Bu kayıt siz düzenlerken başka biri tarafından değiştirildi.', // GB bölüm 4: 409
    validation: MESSAGES.validation_failed,
    network: 'İnternet bağlantısı yok. Bağlantınızı kontrol edip tekrar deneyin.',
    server: 'Bir sorun oluştu. Biraz sonra tekrar deneyin.',
};

export function describeError(error) {
    // 409 için sözleşmede tanımlı özel kodlar kendi metnini taşır; bilinmeyen 409 = sürüm çakışması.
    return MESSAGES[error.code] ?? KIND_FALLBACK[error.kind] ?? KIND_FALLBACK.server;
}

const ACCOUNT_CODES = new Set(['account_disabled', 'no_active_assignment', 'temp_password_expired']);

/** HTTP durumu + gövdeden ApiError üretir (bölüm 1.5 tablosu). */
export function mapError(status, body) {
    const code = typeof body?.message === 'string' ? body.message : '';
    const details = body?.details ?? null;
    let kind = 'server';
    // Korunan mevcut uçlar (bölüm 7.3, AS-1): iptal edilmiş oturum 403 + "Active session required" döner.
    if (status === 401 || (status === 403 && (code === 'session_inactive' || code === 'Active session required'))) kind = 'session';
    else if (status === 403 && ACCOUNT_CODES.has(code)) kind = 'account';
    else if (status === 403 && code === 'password_change_required') kind = 'password';
    else if (status === 403) kind = 'forbidden';
    else if (status === 404) kind = 'notfound';
    else if (status === 409) kind = 'conflict';
    else if (status === 422) kind = 'validation';
    return new ApiError({ status, code: status === 401 ? 'session_inactive' : code, details, kind, fields: parseFields(details) });
}

/** 422 `details` biçimi: "alan: sebep" (birden çoksa ";" veya satır sonu ile ayrılır). */
export function parseFields(details) {
    const fields = {};
    if (typeof details !== 'string') return fields;
    for (const part of details.split(/[;\n]/)) {
        const match = /^\s*([A-Za-z0-9_.\[\]-]+)\s*:\s*(.+?)\s*$/.exec(part);
        if (match) fields[match[1]] = match[2];
    }
    return fields;
}

const TIMEOUT_MS = 30000;

class Client {
    #config = null;
    #getToken = () => null;
    #onSessionEnd = () => {};
    #transport = null;   // sahte API (yalnızca ?mock=1)

    configure({ config, getToken, onSessionEnd }) {
        this.#config = config;
        if (getToken) this.#getToken = getToken;
        if (onSessionEnd) this.#onSessionEnd = onSessionEnd;
    }

    /** Sahte API aktarıcısı: async ({ type, name, body }) => json. Yalnızca js/api/mock.js çağırır. */
    useTransport(transport) {
        this.#transport = transport;
    }

    newRequestId() {
        return crypto.randomUUID();
    }

    rpc(name, args = {}) {
        return this.#send('rpc', name, args);
    }

    fn(name, body = {}) {
        return this.#send('fn', name, body);
    }

    async #send(type, name, body) {
        try {
            return this.#transport ? await this.#transport({ type, name, body }) : await this.#fetch(type, name, body);
        } catch (error) {
            const apiError = error instanceof ApiError ? error : new ApiError({ kind: 'network', code: 'network_error', details: String(error?.message ?? error) });
            if (apiError.kind === 'session' || apiError.kind === 'account') this.#onSessionEnd(apiError);
            throw apiError;
        }
    }

    async #fetch(type, name, body) {
        const config = this.#config;
        if (!config?.configured) throw new ApiError({ kind: 'server', code: 'not_configured', details: 'Bağlantı ayarı yok' });
        const path = type === 'rpc' ? `/rest/v1/rpc/${encodeURIComponent(name)}` : `/functions/v1/${encodeURIComponent(name)}`;
        const token = this.#getToken();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        let response;
        try {
            response = await fetch(config.url + path, {
                method: 'POST',
                redirect: 'error',
                signal: controller.signal,
                headers: {
                    apikey: config.key,
                    'Content-Type': 'application/json',
                    ...(token && { Authorization: `Bearer ${token}` }),
                },
                body: JSON.stringify(body ?? {}),
            });
        } catch (error) {
            throw new ApiError({ kind: 'network', code: 'network_error', details: String(error?.message ?? error) });
        } finally {
            clearTimeout(timer);
        }
        const text = await response.text().catch(() => '');
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch { /* gövde JSON değil */ }
        if (!response.ok) throw mapError(response.status, json);
        return json;
    }
}

export const api = new Client();
