// Dashboard (W1.6). Yalnızca 1. aşama kartları (GB 5.1). Hangi kartın geleceğine sunucu yetkiye göre karar verir:
// yetkisi olmayan kart gym_dashboard yanıtında hiç bulunmaz (API-Sozlesmesi.md 6.4.1); arayüz yalnızca gelen kartları çizer.
// Her kart yükleniyor / boş / hata durumunu ortak bileşenlerle gösterir (js/ui/view.js, empty.js, error.js).
// "Kurulumu tamamla" kartı gym_setup_state.optional bilgisinden türetilir; kapatma tercihi yalnızca bu tarayıcıda (localStorage) tutulur.
import { api } from '../api/client.js';
import { state, titleLabel, isOwner, can } from '../state.js';
import { h } from '../ui/dom.js';
import { badge } from '../ui/badge.js';
import { loadView } from '../ui/view.js';
import { emptyView } from '../ui/empty.js';
import { auditRow } from '../ui/audit-satir.js';

const TITLES = { branch_manager: 'Şube yöneticisi', receptionist: 'Resepsiyon', trainer: 'Antrenör', custom: 'Özel yetki' };
const DISMISS_PREFIX = 'ig.setupCardDismissed.';

export default function render({ container }) {
    let alive = true;
    const branch = state.session.branches.find(item => item.id === state.branchId);
    const scope = state.allBranches ? 'Tüm şubeler' : branch?.name;
    const setupSlot = h('div', { class: 'dash-setup' });
    const grid = h('div', { class: 'dash-grid' });
    container.append(
        h('div', { class: 'page-head' }, h('h1', { text: `Merhaba, ${state.session.user.name}` }), badge(titleLabel(), 'accent')),
        h('p', { class: 'dash-scope', text: scope ? `${scope} · özet` : `${state.session.business.name} işletmesi · özet` }),
        setupSlot, grid,
    );

    // Owner için kurulum durumu: hem "Kurulumu tamamla" hem de şube özeti (yönetici bilgisi) kartı bunu kullanır.
    let setupPromise = null;
    const getSetup = () => {
        setupPromise ??= api.rpc('gym_setup_state').catch(error => { setupPromise = null; throw error; });   // hata sonrası "Tekrar dene" yeni istek atar
        return setupPromise;
    };
    if (isOwner()) {
        void loadView(setupSlot, getSetup, {
            loading: { lines: 2 },
            isEmpty: () => false,
            render: (setup, slot) => {
                slot.replaceChildren();
                if (alive && shouldShowSetupCard(setup)) slot.append(setupCard(setup, () => slot.replaceChildren()));
            },
        });
    }

    void loadView(grid, () => api.rpc('gym_dashboard', { branch_id: state.allBranches ? null : state.branchId }), {
        loading: { blocks: 2, lines: 3 },
        isEmpty: data => Object.keys(data?.cards ?? {}).length === 0,
        empty: () => ({
            icon: '📋',
            title: 'Bu şubede gösterilecek bilgi yok',
            message: 'Yetkinize bağlı özet kartları burada görünür. Soldaki menüden çalışabileceğiniz sayfalara geçebilirsiniz.',
        }),
        render: (data, el) => {
            if (!alive) return;
            const cards = data.cards ?? {};
            const nodes = [
                cards.staff_summary && staffCard(cards.staff_summary),
                cards.members_summary && membersCard(cards.members_summary),
                cards.trainer_summary && trainerCard(cards.trainer_summary),
                cards.branches_overview && cards.branches_overview.length > 1 && branchesCard(cards.branches_overview, getSetup),
                cards.recent_audit && auditCard(cards.recent_audit),
            ].filter(Boolean);
            if (nodes.length === 0) { el.append(emptyView({ icon: '📋', title: 'Bu şubede gösterilecek bilgi yok', message: 'Yetkinize bağlı özet kartları burada görünür.' })); return; }
            el.append(...nodes);
        },
    });
    return () => { alive = false; };
}

/* ---------- Kurulumu tamamla ---------- */

function dismissKey() { return DISMISS_PREFIX + (state.session?.business?.id ?? ''); }
function isDismissed() { try { return localStorage.getItem(dismissKey()) === '1'; } catch { return false; } }
function rememberDismiss() { try { localStorage.setItem(dismissKey(), '1'); } catch { /* depolama yok: bu oturumda kapalı kalır */ } }

/** API-Sozlesmesi.md 6.3.4: tek şubede yalnızca ekip bakılır; çok şubede yöneticisiz şube veya ekip eksikliği. */
function setupTodos(setup) {
    if (!setup?.completed) return [];
    const todos = [];
    const missing = setup.optional?.managers?.branches_without_manager ?? 0;
    if ((setup.active_branch_count ?? 0) > 1 && missing > 0) todos.push(`${missing} şubenin yöneticisi yok.`);
    if (setup.optional?.team?.has_staff_besides_owner === false) todos.push('Ekibinize henüz personel eklenmedi.');
    return todos;
}
const shouldShowSetupCard = setup => !isDismissed() && setupTodos(setup).length > 0;

function setupCard(setup, onDismiss) {
    const todos = setupTodos(setup);
    return h('section', { class: 'card dash-card dash-setup-card', 'aria-labelledby': 'dash-setup-title' },
        h('div', { class: 'dash-card-head' },
            h('h2', { id: 'dash-setup-title', text: 'Kurulumu tamamlayın' }),
            h('button', {
                class: 'icon-button', type: 'button', 'aria-label': 'Kurulumu tamamla kartını gizle', title: 'Gizle', text: '✕',
                on: { click: () => { rememberDismiss(); onDismiss(); } },
            })),
        h('p', { text: 'İşletmeniz çalışıyor; birkaç isteğe bağlı adım kaldı.' }),
        h('ul', { class: 'dash-todo' }, todos.map(text => h('li', { text }))),
        h('div', { class: 'dash-card-actions' }, h('a', { class: 'btn btn-primary', href: '#/kurulum', text: 'Kuruluma devam et' })));
}

/* ---------- Kartlar ---------- */

function card(title, ...content) {
    return h('section', { class: 'card dash-card' }, h('h2', { text: title }), ...content);
}

function stat(value, label, tone) {
    return h('div', { class: `stat${tone ? ` stat-${tone}` : ''}` },
        h('div', { class: 'stat-value', text: String(value) }),
        h('div', { class: 'stat-label', text: label }));
}

function cardLink(href, label) {
    return h('div', { class: 'dash-card-actions' }, h('a', { class: 'btn btn-sm', href, text: label }));
}

function staffCard(data) {
    if (!data.total) {
        return card('Aktif personel', emptyView({
            icon: '👥', title: 'Bu şubede henüz personel yok.',
            message: can('staff.manage') ? 'İlk kişiyi eklemek için Personel sayfasına gidin.' : undefined,
            action: can('staff.manage') ? { label: 'Personel ekle', href: '#/personel' } : undefined,
        }));
    }
    const rows = Object.entries(data.by_title ?? {}).filter(([, count]) => count > 0);
    return card('Aktif personel',
        h('div', { class: 'stat-row' }, stat(data.total, 'kişi')),
        h('ul', { class: 'dash-breakdown', 'aria-label': 'Unvana göre dağılım' }, rows.map(([title, count]) => h('li', {},
            h('span', { text: TITLES[title] ?? title }), h('strong', { text: String(count) })))),
        can('staff.manage') && cardLink('#/personel', 'Personeli aç'));
}

function membersCard(data) {
    if (!data.total) {
        return card('Üyeler', emptyView({ icon: '🧾', title: 'Bu şubede henüz üye yok.', action: { label: 'Üyelere git', href: '#/uyeler' } }));
    }
    return card('Üyeler',
        h('div', { class: 'stat-row' }, stat(data.active, 'aktif üye', 'ok'), stat(data.expired, 'süresi dolmuş', data.expired ? 'warn' : null), stat(data.total, 'toplam')),
        cardLink('#/uyeler', 'Üyelere git'));
}

function trainerCard(data) {
    if (!data.assigned_members) {
        // Owner'da atanmış üye genellikle 0'dır: kart gösterilmez (API-Sozlesmesi.md 6.4.1).
        if (isOwner()) return null;
        return card('Üyelerim', emptyView({ icon: '🏋️', title: 'Size atanmış üye yok.', message: 'Üyeler size antrenör olarak atandığında burada görünür.' }));
    }
    return card('Üyelerim',
        h('div', { class: 'stat-row' }, stat(data.assigned_members, 'atanmış üye'), stat(data.awaiting_program, 'program bekleyen', data.awaiting_program ? 'warn' : null)),
        cardLink('#/uyelerim', 'Üyelerime git'));
}

function auditCard(entries) {
    if (!entries.length) {
        return card('Son personel işlemleri', emptyView({ icon: '📜', title: 'Henüz işlem kaydı yok.', message: 'Personel ve yetki işlemleri yapıldıkça burada görünür.' }));
    }
    return h('section', { class: 'card dash-card dash-card-wide' },
        h('h2', { text: 'Son personel işlemleri' }),
        h('ul', { class: 'audit-list' }, entries.slice(0, 10).map(entry => auditRow(entry, { withBranch: state.allBranches }))),
        cardLink('#/islem-gecmisi', 'Tüm işlem geçmişi'));
}

/** Owner, "Tüm şubeler" ve çok şubede: her şubenin yönetici durumu (gym_setup_state.branches). */
function branchesCard(branches, getSetup) {
    const body = h('div');
    void loadView(body, () => getSetup().catch(() => null), {
        loading: { lines: 2 },
        isEmpty: () => false,
        render: (setup, el) => {
            const info = new Map((setup?.branches ?? []).map(item => [item.id, item]));
            el.append(h('ul', { class: 'dash-branches' }, branches.map(item => {
                const detail = info.get(item.id);
                return h('li', {},
                    h('a', { href: `#/subeler/${encodeURIComponent(item.id)}`, text: item.name }),
                    detail && (detail.owner_managed
                        ? badge('Owner yönetiyor', 'info')
                        : badge(detail.manager_count > 1 ? `${detail.manager_count} şube yöneticisi` : 'Şube yöneticisi var', 'ok')));
            })));
        },
    });
    return h('section', { class: 'card dash-card' }, h('h2', { text: 'Şubeler' }), body, cardLink('#/subeler', 'Şubeleri aç'));
}
