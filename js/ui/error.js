// Hata, yetki yok (403), oturum bitti (401), sürüm çakışması (409) ve bağlantı yok görünümleri.
// errorView(err, { onRetry }) ApiError.kind'a göre doğru görünümü seçer. Teknik kod yalnızca "Ayrıntılar" altındadır.
import { h } from './dom.js';
import { describeError } from '../api/client.js';

function view({ icon, title, message, actions = [], details, error = false }) {
    return h('section', { class: `state-view ${error ? 'state-error' : ''}`.trim(), role: error ? 'alert' : null },
        h('div', { class: 'state-icon', 'aria-hidden': 'true', text: icon }),
        h('h2', { text: title }),
        h('p', { text: message }),
        actions.length > 0 && h('div', { class: 'state-actions' }, actions),
        details && h('details', {}, h('summary', { text: 'Ayrıntılar' }), h('code', { text: details })));
}

const retryButton = onRetry => onRetry && h('button', { class: 'btn btn-primary', type: 'button', text: 'Tekrar dene', on: { click: onRetry } });

/** Hata + Tekrar dene. */
export function errorView(error, { onRetry, title } = {}) {
    const kind = error?.kind ?? 'server';
    if (kind === 'forbidden') return forbiddenView(error);
    if (kind === 'session') return sessionEndedView();
    if (kind === 'conflict') return conflictView({ onReload: onRetry });
    const details = [error?.code, error?.details, error?.status ? `HTTP ${error.status}` : ''].filter(Boolean).join(' · ');
    return view({
        icon: kind === 'network' ? '📡' : '⚠️',
        title: title ?? (kind === 'network' ? 'Bağlantı kurulamadı' : 'Bir şey ters gitti'),
        message: error ? describeError(error) : 'Bir sorun oluştu. Biraz sonra tekrar deneyin.',
        actions: [retryButton(onRetry)].filter(Boolean),
        details,
        error: true,
    });
}

/** 403: "Bu işlem için yetkiniz yok. Yöneticinize başvurun." */
export function forbiddenView(error) {
    return view({
        icon: '🔒',
        title: 'Yetki yok',
        message: error?.code && error.code !== 'permission_denied' ? describeError(error) : 'Bu işlem için yetkiniz yok. Yöneticinize başvurun.',
        actions: [h('a', { class: 'btn', href: '#/dashboard', text: 'Ana sayfaya dön' })],
        details: error?.details ?? null,
    });
}

/** 401: giriş ekranına dönülür (yönlendirmeyi js/app.js yapar). Bu görünüm yönlendirme beklerken gösterilir. */
export function sessionEndedView() {
    return view({ icon: '⏱️', title: 'Oturum sona erdi', message: 'Oturum sona erdi. Yeniden giriş yapın.', actions: [] });
}

/** 409: kullanıcının girdisi ekranda kalır; güncel veri yüklenir. */
export function conflictView({ onReload } = {}) {
    return view({
        icon: '🔁',
        title: 'Kayıt değişti',
        message: 'Bu kayıt siz düzenlerken başka biri tarafından değiştirildi.',
        actions: [onReload && h('button', { class: 'btn btn-primary', type: 'button', text: 'Güncel veriyi yükle', on: { click: onReload } })].filter(Boolean),
    });
}

/** Formun üstünde gösterilen satır içi 409 notu (girdi silinmez). */
export function conflictNote() {
    return h('p', { class: 'inline-note', role: 'alert', text: 'Bu kayıt siz düzenlerken başka biri tarafından değiştirildi. Güncel veri yüklendi; girdiğiniz bilgiler yerinde duruyor.' });
}
