// Bildirim zili (üst bar, W1.6). Okunmamış sayısı, açılır liste, tıklayınca ilgili sayfaya gitme, okundu işaretleme.
// Oturum açılınca bildirimleri alır, sonra sekme görünürken 60 saniyede bir yeniler. Oturum kapanınca zamanlayıcı durur.
// API: gym_notifications, gym_mark_notifications_read (API-Sozlesmesi.md 6.4.4 / 6.4.5).
//   initNotificationBell()   js/layout.js initLayout içinde bir kez çağırır (#app-bell ve #app-bell-count düğümlerini bağlar)
import { api } from '../api/client.js';
import { state, subscribe, isSignedIn } from '../state.js';
import { go } from '../router.js';
import { h, uid } from './dom.js';
import { showLoading } from './skeleton.js';
import { emptyView } from './empty.js';
import { errorView } from './error.js';
import { toast } from './toast.js';
import { formatWhen } from './audit-satir.js';
import { isLocked } from './lock-screen.js';

const REFRESH_MS = 60000;
const ROUTE_PATTERN = /^#\/[A-Za-z0-9_\-/]*(\?[A-Za-z0-9_=&%.\-]*)?$/;   // yalnızca panel içi hash yolları

let button; let countEl; let panel; let list;
let unread = 0;
let items = [];
let loaded = false;      // en az bir kez başarıyla alındı
let failure = null;      // son alma hatası (liste boşken gösterilir)
let loading = false;
let timer = 0;
let activeUser = '';
let requestId = 0;
let open = false;

const mobile = () => window.matchMedia('(max-width: 860px)').matches;

export function initNotificationBell() {
    button = document.getElementById('app-bell');
    countEl = document.getElementById('app-bell-count');
    if (!button || button.dataset.bound) return;
    button.dataset.bound = '1';
    button.disabled = false;
    button.title = 'Bildirimler';
    const panelId = uid('notif');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', panelId);
    panel = h('div', { class: 'notif-panel', id: panelId, role: 'dialog', 'aria-label': 'Bildirimler', hidden: true });
    const wrap = h('span', { class: 'bell-wrap' });
    button.replaceWith(wrap);
    wrap.append(button, panel);

    button.addEventListener('click', () => (open ? close(true) : openPanel()));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && open) { event.stopPropagation(); close(true); }
    });
    wrap.addEventListener('focusout', event => {
        if (open && event.relatedTarget && !wrap.contains(event.relatedTarget)) close(false);
    });
    document.addEventListener('pointerdown', event => { if (open && !wrap.contains(event.target)) close(false); });
    window.addEventListener('resize', () => { if (open) place(); });
    window.addEventListener('scroll', () => { if (open && mobile()) close(false); }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
    subscribe(reason => { if (reason === 'session') syncSession(); });
    syncSession();
}

/* ---------- Oturuma bağlı zamanlayıcı ---------- */

function syncSession() {
    const user = state.session?.user;
    const key = user && !user.must_change_password && isSignedIn() ? user.id : '';
    if (key === activeUser) return;
    activeUser = key;
    clearInterval(timer);
    timer = 0;
    requestId += 1;           // uçuştaki eski istek yok sayılır
    unread = 0; items = []; loaded = false; failure = null; loading = false;
    close(false);
    renderCount();
    if (!key) return;
    void refresh();
    timer = setInterval(tick, REFRESH_MS);
}

/** Zamanlayıcı: yalnızca sekme görünürken, çevrimiçiyken ve ekran kilitli değilken alır. */
function tick() {
    if (!activeUser || document.visibilityState !== 'visible' || !state.online || isLocked()) return;
    void refresh();
}

async function refresh() {
    const mine = ++requestId;
    const user = activeUser;
    loading = !loaded;
    if (open && loading) renderList();
    try {
        const data = await api.rpc('gym_notifications', { limit: 30 });
        if (mine !== requestId || user !== activeUser) return;
        items = Array.isArray(data?.items) ? data.items : [];
        unread = Number(data?.unread_count) || 0;
        loaded = true;
        failure = null;
    } catch (error) {
        if (mine !== requestId || user !== activeUser) return;
        failure = error;       // sayı ve eski liste yerinde kalır; sessiz hata
    } finally {
        if (mine === requestId) {
            loading = false;
            renderCount();
            if (open) renderList();
        }
    }
}

/* ---------- Görünüm ---------- */

function renderCount() {
    const text = unread > 99 ? '99+' : String(unread);
    countEl.textContent = unread > 0 ? text : '';
    countEl.hidden = unread === 0;
    button.setAttribute('aria-label', unread > 0 ? `Bildirimler, ${unread} okunmamış` : 'Bildirimler');
}

function openPanel() {
    open = true;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    renderList();
    place();
    (panel.querySelector('.notif-item') ?? panel).focus?.();
    void refresh();
}

function close(restoreFocus) {
    if (!panel) return;
    const wasOpen = open;
    open = false;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus) button.focus();
}

function place() {
    const rect = button.getBoundingClientRect();
    panel.style.top = `${Math.round(rect.bottom + 6)}px`;
    const width = panel.offsetWidth;
    const right = Math.max(8, Math.min(window.innerWidth - rect.right, window.innerWidth - width - 8));
    panel.style.right = `${Math.round(right)}px`;
}

function renderList() {
    const hadFocus = panel.contains(document.activeElement);
    const head = h('div', { class: 'notif-head' },
        h('strong', { text: 'Bildirimler' }),
        unread > 0 && h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Tümünü okundu işaretle', on: { click: markAll } }));
    list = h('div', { class: 'notif-body' });
    panel.replaceChildren(head, list);
    panel.tabIndex = -1;
    if (loading && !loaded) {
        showLoading(list, { lines: 3 });
    } else if (failure && !loaded) {
        list.append(errorView(failure, { onRetry: () => { void refresh(); } }));
    } else if (items.length === 0) {
        list.append(emptyView({ icon: '🔔', title: 'Yeni bildirim yok', message: 'Yetkileriniz değiştiğinde veya sizden bir işlem beklendiğinde burada görürsünüz.' }));
    } else {
        list.append(h('ul', { class: 'notif-list' }, items.map(item => h('li', {},
            h('button', {
                class: `notif-item${item.read_at ? '' : ' unread'}`, type: 'button',
                on: { click: () => openNotification(item) },
            },
            h('span', { class: 'notif-title' }, !item.read_at && h('span', { class: 'notif-dot', 'aria-label': 'Okunmadı' }), item.title),
            item.body && h('span', { class: 'notif-text', text: item.body }),
            h('time', { class: 'notif-time', datetime: item.created_at, text: formatWhen(item.created_at) }))))));
    }
    if (open) place();
    if (hadFocus) (panel.querySelector('.notif-item') ?? panel).focus();   // yeniden çizim odağı kaybettirmesin
}

/* ---------- İşlemler ---------- */

async function markRead(ids) {
    const mine = activeUser;
    try {
        const result = await api.rpc('gym_mark_notifications_read', ids ? { ids } : {});
        if (mine === activeUser && Number.isFinite(result?.unread_count)) { unread = result.unread_count; renderCount(); }
    } catch (error) {
        if (mine === activeUser) {
            toast.error('Bildirim okundu olarak işaretlenemedi. Biraz sonra tekrar deneyin.');
            void refresh();
        }
    }
}

function openNotification(item) {
    close(false);
    requestId += 1; loading = false;      // uçuştaki eski liste isteği bu işaretlemenin üstüne yazmasın
    if (!item.read_at) {
        item.read_at = new Date().toISOString();
        unread = Math.max(0, unread - 1);
        renderCount();
        void markRead([item.id]);
    }
    if (typeof item.route === 'string' && ROUTE_PATTERN.test(item.route)) go(item.route);
}

async function markAll() {
    requestId += 1; loading = false;
    for (const item of items) item.read_at ??= new Date().toISOString();
    unread = 0;
    renderCount();
    renderList();
    panel.focus();
    await markRead(null);
}
