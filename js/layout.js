// Düzen: üst bar, yetkiye göre oluşan sol menü, mobil çekmece, sekme başlığı.
import { routes } from './routes.js';
import { isAllowed } from './router.js';
import { state, isSignedIn, titleLabel } from './state.js';
import { h } from './ui/dom.js';
import { renderBranchSwitcher } from './ui/branch-switcher.js';
import { initGlobalSearch } from './ui/global-search.js';             // W1.6
import { initNotificationBell } from './ui/notification-bell.js';     // W1.6

const $ = id => document.getElementById(id);
let handlers = {};
let lastRoute = null;

export function initLayout(options) {
    handlers = options;
    $('app-menu-toggle').addEventListener('click', () => (isDrawerOpen() ? closeDrawer() : openDrawer()));
    $('app-scrim').addEventListener('click', () => closeDrawer(true));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isDrawerOpen()) closeDrawer(true);
    });
    $('app-logout').addEventListener('click', () => handlers.onLogout?.());
    $('app-switch-user').addEventListener('click', () => handlers.onSwitchUser?.());
    $('app-branch').addEventListener('change', event => handlers.onBranchChange?.(event.target.value));

    if (state.mock) {
        const select = $('app-profile');
        for (const profile of handlers.profiles) select.append(h('option', { value: profile.id, text: profile.label }));
        select.addEventListener('change', () => handlers.onProfileChange?.(select.value));
        $('app-mock-wrap').hidden = false;
    }
    initGlobalSearch();        // W1.6: üst bardaki arama kutusu
    initNotificationBell();    // W1.6: üst bardaki zil
    // Sabit şeritlerin yüksekliği: üst bar ve sol menü onların altına yapışır.
    const banners = $('banners');
    const sync = () => document.documentElement.style.setProperty('--banners-h', `${banners.offsetHeight}px`);
    new ResizeObserver(sync).observe(banners);
    sync();
}

/** Oturum, şube veya rota değişince çağrılır. */
export function update(route = lastRoute) {
    lastRoute = route;
    const bare = Boolean(route?.bare);
    const visible = isSignedIn() && !bare;
    $('app-topbar').hidden = !visible;
    $('app-nav').hidden = !visible;
    $('main').classList.toggle('content-bare', bare);
    if (visible) {
        renderTopbar();
        renderNav(route);
    }
    closeDrawer();
    if (route) setTitle(route.title);
}

export function setTitle(title) {
    const prefix = state.testEnv ? '[TEST] ' : '';
    document.title = `${prefix}${title ? `${title} · ` : ''}Infinity Gym`;
}

function renderTopbar() {
    const session = state.session;
    $('app-user-name').textContent = session.user.name;
    $('app-user-title').textContent = titleLabel();
    renderBranchSwitcher($('app-branch'));
    if (state.mock) $('app-profile').value = handlers.currentProfile?.() ?? '';
}

function renderNav(route) {
    const items = routes.filter(item => item.menu && isAllowed(item));
    const list = h('ul', {}, items.map(item => h('li', {},
        h('a', {
            href: item.path,
            'aria-current': route && route.path === item.path ? 'page' : null,
        }, h('span', { class: 'nav-icon', 'aria-hidden': 'true', text: item.menu.icon }), h('span', { text: item.menu.label })))));
    $('app-nav').replaceChildren(list);
}

/* ---------- Mobil çekmece ---------- */

const isDrawerOpen = () => $('app-nav').classList.contains('open');

function openDrawer() {
    $('app-nav').classList.add('open');
    $('app-scrim').hidden = false;
    $('app-menu-toggle').setAttribute('aria-expanded', 'true');
    $('app-menu-toggle').setAttribute('aria-label', 'Menüyü kapat');
    $('app-nav').querySelector('a')?.focus();
}

function closeDrawer(restoreFocus = false) {
    const wasOpen = isDrawerOpen();
    $('app-nav').classList.remove('open');
    $('app-scrim').hidden = true;
    $('app-menu-toggle').setAttribute('aria-expanded', 'false');
    $('app-menu-toggle').setAttribute('aria-label', 'Menüyü aç');
    if (wasOpen && restoreFocus) $('app-menu-toggle').focus();
}
