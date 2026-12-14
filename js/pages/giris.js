// Giriş sayfası (W1.2). Gerçek modda e-posta + şifre (Supabase Auth), ardından gym_staff_context (js/session.js).
// "Kayıt ol" ve "Beni hatırla" yoktur. Şifre ve e-posta hiçbir yerde saklanmaz. Mock modunda sahte profillerden biri seçilir.
import { state, isSignedIn } from '../state.js';
import { h } from '../ui/dom.js';
import { field } from '../ui/form.js';
import { withBusy } from '../ui/busy-button.js';
import { toast } from '../ui/toast.js';
import { login, authMessage } from '../session.js';

export default async function render({ container }) {
    if (isSignedIn()) {
        location.replace('#/dashboard');
        return undefined;
    }
    if (state.mock) return renderMock(container);

    const email = field({ label: 'E-posta', name: 'email', type: 'email', required: true, autocomplete: 'username' });
    const password = field({ label: 'Şifre', name: 'password', type: 'password', required: true, autocomplete: 'current-password' });
    const summary = h('div', { class: 'form-summary', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Giriş yap' });
    const form = h('form', { class: 'card login-card', novalidate: true },
        h('h1', { text: 'Salon paneli' }),
        h('p', { class: 'field-hint', text: 'Personel hesabınızla giriş yapın.' }),
        state.config?.configured ? null : h('p', { class: 'inline-note', text: 'Bağlantı ayarı yapılmamış. Panel şu an sunucuya bağlanamaz.' }),
        email.el, password.el, summary,
        h('div', { class: 'form-actions' }, submit),
        h('p', { class: 'field-hint', text: 'Şifrenizi unuttuysanız yöneticinizden yeni geçici şifre isteyin.' }));
    if (!state.config?.configured) submit.disabled = true;

    form.addEventListener('submit', event => {
        event.preventDefault();
        void withBusy(submit, async () => {
            email.clearError(); password.clearError();
            summary.hidden = true;
            const address = email.input.value.trim();
            const secret = password.input.value;
            if (!address) email.setError('E-posta adresinizi girin.');
            if (!secret) password.setError('Şifrenizi girin.');
            if (!address || !secret) { (address ? password : email).input.focus(); return; }
            try {
                await login(address, secret);
                password.input.value = '';
                location.hash = '#/dashboard';
            } catch (error) {
                password.input.value = '';
                summary.textContent = authMessage(error);
                summary.hidden = false;
                password.input.focus();
            }
        });
    });
    container.append(h('div', { class: 'login-wrap' }, form));
    email.input.focus();
    return undefined;
}

async function renderMock(container) {
    const mock = await import('../api/mock.js');
    const card = h('section', { class: 'card login-card' },
        h('h1', { text: 'Salon paneli' }),
        h('p', { text: 'Sahte veriyle çalışıyorsunuz. Bir profil seçin.' }));
    for (const profile of mock.profiles) {
        const button = h('button', { class: 'btn', type: 'button', text: profile.label });
        button.addEventListener('click', () => withBusy(button, async () => {
            try {
                await state.actions.signIn(profile.id);
                location.hash = '#/dashboard';
            } catch (error) {
                toast.error(error.userMessage);
            }
        }));
        card.append(h('div', { class: 'field' }, button));
    }
    container.append(h('div', { class: 'login-wrap' }, card));
}
