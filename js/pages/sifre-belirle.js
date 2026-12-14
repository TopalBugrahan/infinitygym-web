// Şifre belirleme (W1.2). must_change_password açıkken açılabilen TEK rota (js/router.js zorlar).
// Akış: Supabase Auth şifre güncelle -> gym_password_changed -> gym_staff_context yeniden yükle -> Dashboard.
import { state } from '../state.js';
import { h } from '../ui/dom.js';
import { field, applyFieldErrors } from '../ui/form.js';
import { withBusy } from '../ui/busy-button.js';
import { toast } from '../ui/toast.js';
import { completePasswordChange, authMessage } from '../session.js';

const MIN_LENGTH = 10;   // API-Sozlesmesi.md AS-5

export default async function render({ container }) {
    if (!state.session?.user?.must_change_password) {
        location.replace('#/dashboard');
        return undefined;
    }
    const password = field({ label: 'Yeni şifre', name: 'password', type: 'password', required: true, autocomplete: 'new-password', hint: `En az ${MIN_LENGTH} karakter olmalı ve geçici şifrenizden farklı olmalı.` });
    const repeat = field({ label: 'Yeni şifre (tekrar)', name: 'repeat', type: 'password', required: true, autocomplete: 'new-password' });
    const summary = h('div', { class: 'form-summary', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Şifreyi kaydet' });
    const logoutButton = h('button', { class: 'btn', type: 'button', text: 'Çıkış yap', on: { click: () => state.actions.logout() } });
    const form = h('form', { class: 'card login-card', novalidate: true },
        h('h1', { text: 'Yeni şifrenizi belirleyin' }),
        h('p', { text: `Merhaba ${state.session.user.name}. Devam etmeden önce geçici şifrenizi değiştirmeniz gerekiyor.` }),
        password.el, repeat.el, summary,
        h('div', { class: 'form-actions' }, submit, logoutButton));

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
                toast.success('Şifreniz belirlendi.');
                location.hash = '#/dashboard';
            } catch (error) {
                if (error.kind === 'session' || error.kind === 'account') return;   // oturum sona erdi: js/app.js yönlendirir
                const unmatched = applyFieldErrors(error, { password });
                const message = unmatched.length ? unmatched.join(' ') : (Object.keys(error.fields ?? {}).length ? '' : authMessage(error));
                summary.textContent = message;
                summary.hidden = !message;
                if (!message) password.input.focus();
            }
        });
    });
    container.append(h('div', { class: 'login-wrap' }, form));
    password.input.focus();
    return undefined;
}
