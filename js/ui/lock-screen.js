// Ekran kilidi. İçeriği tamamen gizler: arkadaki tüm DOM `inert` + aria-hidden olur ve opak bir kaplama gelir.
// Arkadaki düğümler silinmez; aynı kişi kilidi açınca açık form olduğu gibi devam eder.
//   showLock({ userName, verify, describeError, onSwitchUser, hint })
//   verify(password)  -> sunucuda parola doğrulaması (başarısızsa fırlatır)
//   hideLock()        -> kaplamayı kaldırır (oturum bitince veya başka kullanıcı akışında)
import { h, uid } from './dom.js';
import { field } from './form.js';

let overlay = null;
let restore = [];        // inert/aria-hidden'ı bizim eklediğimiz düğümler
let lastFocus = null;
let savedTitle = '';
let cooldownTimer = 0;
let failures = 0;

export const isLocked = () => overlay !== null;

export function showLock({ userName, verify, describeError, onSwitchUser, onUnlocked, hint }) {
    if (overlay) return;
    // Üstte açık modal pencere varsa (üst katmanda kalır) kapat. Dismiss değeri "sayfada kal" olduğundan form korunur.
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    lastFocus = document.activeElement;
    savedTitle = document.title;
    document.title = 'Ekran kilitli · Infinity Gym';
    failures = 0;

    const titleId = uid('lock-title');
    const password = field({ label: 'Şifre', name: 'password', type: 'password', required: true, autocomplete: 'current-password' });
    const summary = h('div', { class: 'form-summary', role: 'alert', hidden: true });
    const unlockButton = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Kilidi aç' });
    const switchButton = h('button', { class: 'btn', type: 'button', text: 'Başka kullanıcıyla giriş' });
    const form = h('form', { class: 'card lock-card', novalidate: true },
        h('h1', { id: titleId, text: 'Ekran kilitlendi' }),
        h('p', { class: 'lock-user' }, 'Oturum açık: ', h('strong', { text: userName })),
        h('p', { class: 'field-hint', text: 'Devam etmek için şifrenizi girin.' }),
        hint && h('p', { class: 'inline-note info', text: hint }),
        password.el, summary,
        h('div', { class: 'form-actions' }, unlockButton, switchButton));

    let busy = false;
    const cooling = () => unlockButton.dataset.cooldown === '1';
    const setSummary = message => { summary.textContent = message ?? ''; summary.hidden = !message; };

    function startCooldown() {
        // Deneme sınırı için istemci tarafında kısa gecikme: 1 sn, 2 sn ... en çok 5 sn.
        let left = Math.min(failures, 5);
        unlockButton.dataset.cooldown = '1';
        unlockButton.disabled = true;
        const tick = () => {
            if (left <= 0) {
                delete unlockButton.dataset.cooldown;
                unlockButton.disabled = false;
                unlockButton.textContent = 'Kilidi aç';
                return;
            }
            unlockButton.textContent = `Bekleyin (${left})`;
            left -= 1;
            cooldownTimer = setTimeout(tick, 1000);
        };
        tick();
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy || cooling()) return;
        const value = password.input.value;
        if (!value) {
            password.setError('Şifrenizi girin.');
            password.input.focus();
            return;
        }
        password.clearError();
        setSummary(null);
        busy = true;
        unlockButton.disabled = true;
        unlockButton.textContent = 'Doğrulanıyor…';
        try {
            await verify(value);
            password.input.value = '';
            hideLock({ focus: true });
            onUnlocked?.();
        } catch (error) {
            if (!overlay) return;   // bu sırada oturum bitti
            failures += 1;
            password.input.value = '';
            setSummary(describeError ? describeError(error) : 'Şifre doğrulanamadı.');
            startCooldown();
            password.input.focus();
        } finally {
            busy = false;
            if (overlay && !cooling()) { unlockButton.disabled = false; unlockButton.textContent = 'Kilidi aç'; }
        }
    });
    switchButton.addEventListener('click', () => {
        if (busy) return;
        password.input.value = '';
        void onSwitchUser();
    });

    overlay = h('div', { class: 'lock-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, form);
    // Arkadaki her şey erişilemez olur (silinmez).
    restore = [];
    for (const element of document.body.children) {
        if (element.tagName === 'SCRIPT') continue;
        restore.push({ element, inert: element.inert, ariaHidden: element.getAttribute('aria-hidden') });
        element.inert = true;
        element.setAttribute('aria-hidden', 'true');
    }
    document.body.append(overlay);
    password.input.focus();
}

/** Kaplamayı kaldırır. focus:true ise odak kilitten önceki öğeye döner (aynı kişi açınca). */
export function hideLock({ focus = false } = {}) {
    if (!overlay) return;
    clearTimeout(cooldownTimer);
    overlay.remove();
    overlay = null;
    for (const item of restore) {
        item.element.inert = item.inert;
        if (item.ariaHidden === null) item.element.removeAttribute('aria-hidden');
        else item.element.setAttribute('aria-hidden', item.ariaHidden);
    }
    restore = [];
    document.title = savedTitle;
    if (focus && lastFocus?.isConnected) lastFocus.focus();
    lastFocus = null;
}
