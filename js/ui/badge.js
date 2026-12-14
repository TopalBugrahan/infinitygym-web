// Rozet. tone: neutral | accent | ok | warn | danger | info
import { h } from './dom.js';

export const badge = (text, tone = 'neutral') => h('span', { class: `badge ${tone === 'neutral' ? '' : `badge-${tone}`}`.trim(), text });

// API-Sozlesmesi.md 2.2 / 2.3 durum değerleri.
const STATUS = {
    active: ['Aktif', 'ok'],
    scheduled: ['Başlayacak', 'info'],
    ended: ['Sona erdi', 'neutral'],
    inactive: ['Görevi yok', 'neutral'],
    disabled: ['Devre dışı', 'danger'],
    must_change_password: ['Şifre bekliyor', 'warn'],
};
export function statusBadge(status) {
    const [text, tone] = STATUS[status] ?? [status, 'neutral'];
    return badge(text, tone);
}
