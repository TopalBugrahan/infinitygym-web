// Başlangıç: yapılandırma, sahte API (yalnızca ?mock=1), düzen, router, bağlantı ve sürüm izleme.
// Clickjacking koruması: meta CSP frame-ancestors taşıyamaz, bu yüzden bir çerçeve içinde çizmeyi reddet.
if (window.top !== window.self) {
    document.body.replaceChildren();
    throw new Error('Framing is not allowed.');
}

import { api } from './api/client.js';
import { state, setSession, subscribe, isDirty, isSignedIn } from './state.js';
import { initRouter, rerender, confirmLeave } from './router.js';
import { initLayout, update as updateLayout } from './layout.js';
import { initOffline } from './ui/offline.js';
import { startVersionWatch } from './version.js';
import { toast } from './ui/toast.js';
import { confirmDialog, openDialog } from './ui/dialog.js';
import { h } from './ui/dom.js';
import { initSession, signOut } from './session.js';
import { isLocked } from './ui/lock-screen.js';
import { applyStoredBranch, changeBranch } from './ui/branch-switcher.js';

const query = new URLSearchParams(location.search);
let mock = null;   // js/api/mock.js modülü; yalnızca ?mock=1 iken yüklenir

async function loadConfig() {
    try {
        state.config = await fetch('./config.json', { cache: 'no-store' }).then(response => response.json());
        // Açıkça "production" olmayan her ortam test ortamı sayılır (T0.1).
        state.testEnv = state.config.environment !== 'production';
    } catch {
        state.testEnv = true;
    }
    document.getElementById('env-banner').hidden = !state.testEnv;
}

/** Oturumu kurar. Mock modunda belirtilen profille, gerçekte (W1.2) giriş sonrası çağrılır. */
async function signIn(profileId) {
    if (profileId) mock.setProfile(profileId);
    const context = await api.rpc('gym_staff_context');
    applyStoredBranch(context);
    setSession(context, state.mock ? 'mock-token' : state.token);
}

async function endSession(error) {
    if (state.ending || !isSignedIn()) return;
    state.ending = true;
    try {
        if (isDirty() && !isLocked()) {   // kilitliyken uyarı penceresi açılmaz (içerik gizli kalmalı)
            const leave = await confirmDialog({
                title: 'Oturum sona erdi',
                message: 'Oturum sona erdi ve kaydedilmemiş değişiklikleriniz var. Giriş ekranına dönerseniz bu bilgiler kaybolur.',
                confirmLabel: 'Giriş ekranına dön', cancelLabel: 'Sayfada kal', danger: true,
            });
            if (!leave) {
                state.sessionExpired = true;
                toast.warn('Oturum sona erdi. Bilgilerinizi kaydedemezsiniz; yeniden giriş yapmanız gerekir.', { duration: 0 });
                return;
            }
        }
        await signOut();   // sunucu oturumunu kapatmayı dener (zaten bitmişse sessizce yok sayılır), belleği temizler, girişe döner
        toast.error(error?.userMessage ?? 'Oturum sona erdi. Yeniden giriş yapın.');
    } finally {
        state.ending = false;
    }
}

async function logout() {
    if (!(await confirmLeave())) return;
    const closed = await signOut();
    if (closed) toast.success('Çıkış yapıldı.');
    else toast.warn('Panel kapatıldı. Sunucudaki oturum sonlandırılamadı.');
}

async function switchProfile(id) {
    if (!(await confirmLeave())) { updateLayout(); return; }
    try {
        await signIn(id);
        toast.info('Profil değişti.');
        if (location.hash === '#/dashboard') await rerender();
        else location.hash = '#/dashboard';
    } catch (error) {
        toast.error(error.userMessage);
    }
}

function switchUser() {
    if (!state.mock) {
        // Gerçek mod: kilit beklemeden "Başka kullanıcıyla giriş". Kaydedilmemiş form varsa önce sorulur.
        void confirmLeave().then(ok => (ok ? signOut() : undefined));
        return;
    }
    // Mock: profil listesi.
    const buttons = mock.profiles.map(profile => h('button', {
        class: 'btn', type: 'button', text: profile.label,
        on: { click: () => { dialogHandle.close(); void switchProfile(profile.id); } },
    }));
    const dialogHandle = { close: () => document.querySelector('dialog.dialog')?.close() };
    void openDialog({
        title: 'Kullanıcı değiştir',
        body: h('div', { class: 'demo-row' }, buttons),
        actions: [{ label: 'Vazgeç', value: null }],
    });
}

async function main() {
    await loadConfig();
    api.configure({ config: state.config, getToken: () => state.token, onSessionEnd: endSession });
    initSession();

    if (query.get('mock') === '1') {
        mock = await import('./api/mock.js');
        api.useTransport(mock.mockTransport);
        state.mock = true;
        state.loginPath = '#/giris';
    }

    state.actions = { signIn, logout, switchUser, endSession };   // sayfalar (giriş vb.) app.js'i içe aktarmadan kullanır
    initOffline();
    initLayout({
        profiles: mock?.profiles,
        currentProfile: () => mock?.getProfile(),
        onLogout: logout,
        onSwitchUser: switchUser,
        onProfileChange: switchProfile,
        onBranchChange: async value => {
            if (!(await changeBranch(value))) updateLayout();   // vazgeçildiyse select eski şubeye döner
        },
    });
    subscribe(reason => {
        if (reason === 'session' || reason === 'branch') updateLayout();
        if (reason === 'branch') void rerender();
    });

    if (state.mock) {
        try { await signIn(mock.profiles.some(item => item.id === query.get('profile')) ? query.get('profile') : 'owner'); } catch (error) { toast.error(error.userMessage); }
    }

    await initRouter({
        container: document.getElementById('main'),
        onRendered: ({ route }) => updateLayout(route),
    });
    startVersionWatch();
}

main();
