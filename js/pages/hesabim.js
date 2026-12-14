// #/hesabim · Hesabım (W1.6). GB 5.4: ad, e-posta, görevler, her şubedeki yetkiler (salt okunur) ve Şifre değiştir.
// Yetkilerim bölümünü W1.4 doldurur: js/ui/yetkilerim.js içindeki renderYetkilerim(container, { session }) (bağlantı noktası).
// Şifre değiştirme js/session.js completePasswordChange ile aynı akıştır (Auth şifre güncelle -> gym_password_changed -> bağlamı yenile).
// gym_password_changed bayrak kapalıyken zararsızdır (API-Sozlesmesi.md 6.1.2, idempotent); sunucu "Şifre değiştirildi" kaydını bu çağrıyla düşer.
import { state } from '../state.js';
import { h } from '../ui/dom.js';
import { badge } from '../ui/badge.js';
import { field, applyFieldErrors, trackDirty } from '../ui/form.js';
import { withBusy } from '../ui/busy-button.js';
import { toast } from '../ui/toast.js';
import { renderYetkilerim } from '../ui/yetkilerim.js';
import { completePasswordChange, authMessage } from '../session.js';

const MIN_LENGTH = 10;    // API-Sozlesmesi.md AS-5
const DIRTY_KEY = 'hesabim-sifre';
const TITLES = { owner: 'İşletme yöneticisi', branch_manager: 'Şube yöneticisi', receptionist: 'Resepsiyon', trainer: 'Antrenör', custom: 'Özel yetki' };
const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'Europe/Istanbul' });
const formatDay = value => (value ? dateFormat.format(new Date(`${value}T12:00:00+03:00`)) : '');

export default function render({ container }) {
    const { user, business } = state.session;
    const assignments = (state.session.assignments ?? []).filter(item => item.status === 'active' || !item.status);
    const cleanups = [];

    const info = h('section', { class: 'card', 'aria-labelledby': 'acc-info' },
        h('h2', { id: 'acc-info', text: 'Hesap bilgilerim' }),
        h('dl', { class: 'acc-dl' },
            h('dt', { text: 'Ad' }), h('dd', { text: user.name }),
            h('dt', { text: 'E-posta' }), h('dd', { text: user.email }),
            h('dt', { text: 'İşletme' }), h('dd', { text: business?.name ?? '' })));

    const duties = h('section', { class: 'card', 'aria-labelledby': 'acc-duties' },
        h('h2', { id: 'acc-duties', text: 'Görevlerim' }),
        assignments.length === 0
            ? h('p', { class: 'field-hint', text: 'Aktif bir göreviniz yok.' })
            : h('ul', { class: 'acc-duties' }, assignments.map(item => h('li', {},
                h('strong', { text: item.branch_name ?? 'Tüm işletme' }),
                badge(TITLES[item.title] ?? item.title, item.title === 'owner' ? 'accent' : 'neutral'),
                h('span', { class: 'field-hint', text: [item.starts_on && `${formatDay(item.starts_on)} tarihinden beri`, item.ends_on && `${formatDay(item.ends_on)} tarihine kadar`].filter(Boolean).join(' · ') })))));

    const permissionBody = h('div', { id: 'yetkilerim-body' });
    const permissions = h('section', { class: 'card', 'aria-labelledby': 'acc-perms', id: 'yetkilerim' },
        h('h2', { id: 'acc-perms', text: 'Yetkilerim' }), permissionBody);
    const cleanup = renderYetkilerim(permissionBody, { session: state.session });
    if (typeof cleanup === 'function') cleanups.push(cleanup);

    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'Hesabım' })), info, duties, permissions, passwordCard());
    return () => { for (const fn of cleanups) fn(); };
}

function passwordCard() {
    const password = field({ label: 'Yeni şifre', name: 'password', type: 'password', required: true, autocomplete: 'new-password', hint: `En az ${MIN_LENGTH} karakter olmalı ve şu anki şifrenizden farklı olmalı.` });
    const repeat = field({ label: 'Yeni şifre (tekrar)', name: 'repeat', type: 'password', required: true, autocomplete: 'new-password' });
    const summary = h('div', { class: 'form-summary', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Şifreyi değiştir' });
    submit.dataset.save = '';
    const form = h('form', { class: 'acc-form', novalidate: true }, password.el, repeat.el, summary, h('div', { class: 'form-actions' }, submit));
    const dirty = trackDirty(form, DIRTY_KEY);

    form.addEventListener('submit', event => {
        event.preventDefault();
        void withBusy(submit, async () => {
            password.clearError(); repeat.clearError();
            summary.hidden = true;
            const value = password.input.value;
            if (value.length < MIN_LENGTH) password.setError(`Şifre en az ${MIN_LENGTH} karakter olmalı.`);
            else if (value !== repeat.input.value) repeat.setError('Şifreler aynı değil.');
            const first = [password, repeat].find(item => item.input.getAttribute('aria-invalid') === 'true');
            if (first) { first.input.focus(); return; }
            try {
                await completePasswordChange(value);
                password.input.value = ''; repeat.input.value = '';
                dirty.clear();
                toast.success('Şifreniz değiştirildi.');
            } catch (error) {
                if (error.kind === 'session' || error.kind === 'account') return;   // oturum sona erdi: js/app.js yönlendirir
                const unmatched = applyFieldErrors(error, { password });
                const message = unmatched.length ? unmatched.join(' ') : (Object.keys(error.fields ?? {}).length ? '' : authMessage(error));
                summary.textContent = message;
                summary.hidden = !message;
            }
        });
    });
    return h('section', { class: 'card', 'aria-labelledby': 'acc-pw' },
        h('h2', { id: 'acc-pw', text: 'Şifre değiştir' }),
        form);
}
