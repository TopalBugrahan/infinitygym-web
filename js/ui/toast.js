// Bildirim (toast). Başarı: "Üye kaydedildi." gibi kısa metin, birkaç saniye sonra kaybolur.
//   toast.success('Üye kaydedildi.');  toast.error('...');  toast.info('...');  toast.warn('...');
//   toast.show({ message, tone, duration: 0 /* kalıcı */, action: { label: 'Yenile', onClick } })
import { h } from './dom.js';

const DEFAULT_DURATION = { success: 4000, info: 5000, warn: 7000, error: 8000 };

function region() {
    return document.getElementById('toast-region');
}

function show({ message, tone = 'info', duration, action } = {}) {
    const root = region();
    const time = duration ?? DEFAULT_DURATION[tone] ?? 5000;
    let timer = 0;
    const element = h('div', { class: `toast toast-${tone}`, role: tone === 'error' ? 'alert' : 'status' },
        h('span', { class: 'toast-message', text: message }));
    const close = () => {
        clearTimeout(timer);
        element.remove();
    };
    if (action) {
        element.append(h('button', {
            class: 'btn btn-sm btn-primary', type: 'button', text: action.label,
            on: { click: () => { action.onClick?.(); close(); } },
        }));
    }
    if (time > 0) {
        // Fare veya klavye odağı üzerindeyken kaybolmasın.
        const start = () => { timer = setTimeout(close, time); };
        element.addEventListener('mouseenter', () => clearTimeout(timer));
        element.addEventListener('mouseleave', start);
        element.addEventListener('focusin', () => clearTimeout(timer));
        element.addEventListener('focusout', start);
        start();
    } else {
        element.append(h('button', { class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': 'Kapat', text: '✕', on: { click: close } }));
    }
    root.append(element);
    return { close };
}

export const toast = {
    show,
    success: (message, options) => show({ ...options, message, tone: 'success' }),
    error: (message, options) => show({ ...options, message, tone: 'error' }),
    info: (message, options) => show({ ...options, message, tone: 'info' }),
    warn: (message, options) => show({ ...options, message, tone: 'warn' }),
};
