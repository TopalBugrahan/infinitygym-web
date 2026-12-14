// #/islem-gecmisi · İşlem geçmişi (W1.6). GB 3.5, API-Sozlesmesi.md 6.4.2 (gym_audit_log).
// Filtreler: kişi, işlem türü, tarih aralığı. Sayfalama: Önceki / Sonraki (cursor yığını). Satırlar sade cümledir.
// Sunucu kapsamı belirler: owner tüm şubeleri ve işletme geneli kayıtları, audit.view sahibi yalnızca seçili şubesini görür.
import { api } from '../api/client.js';
import { state, isOwner, can } from '../state.js';
import { h } from '../ui/dom.js';
import { field } from '../ui/form.js';
import { loadView } from '../ui/view.js';
import { withBusy } from '../ui/busy-button.js';
import { auditRow, ACTION_GROUPS, ACTION_LABELS } from '../ui/audit-satir.js';

const PAGE_SIZE = 25;
const DAY_MS = 86400000;

let permissionNames = null;    // gym_permission_catalog: anahtar -> ad (yetki değişikliği satırında "Kaldırılan: Üyelik iptali")
async function loadPermissionNames() {
    if (permissionNames) return permissionNames;
    try {
        const catalog = await api.rpc('gym_permission_catalog');
        permissionNames = Object.fromEntries((catalog?.permissions ?? []).map(item => [item.key, item.name]));
    } catch {
        permissionNames = {};     // ad çözülemezse yetki anahtarı gösterilir
    }
    return permissionNames;
}

function permissionDetail(entry, names) {
    if (entry.action !== 'staff.permissions_changed') return null;
    const before = new Set(entry.before?.permissions ?? []);
    const after = new Set(entry.after?.permissions ?? []);
    const name = key => names[key] ?? key;
    const added = [...after].filter(key => !before.has(key)).map(name);
    const removed = [...before].filter(key => !after.has(key)).map(name);
    return [added.length && `Eklenen: ${added.join(', ')}`, removed.length && `Kaldırılan: ${removed.join(', ')}`].filter(Boolean).join(' · ') || null;
}

/** "2026-12-12" (Türkiye günü) -> UTC ISO. Türkiye yaz saati uygulamıyor, sabit +03:00. */
const dayStart = date => new Date(`${date}T00:00:00+03:00`);

export default function render({ container }) {
    let alive = true;
    const allBranches = state.allBranches;
    const branchId = allBranches ? null : state.branchId;
    const branch = state.session.branches.find(item => item.id === state.branchId);

    const people = new Map();      // actor_id -> ad (kişi süzgeci)
    const person = field({ label: 'Kişi', name: 'actor', options: [{ value: '', label: 'Herkes' }] });
    const action = field({
        label: 'İşlem türü', name: 'action',
        options: [{ value: '', label: 'Tüm işlemler' }],
    });
    action.input.append(...ACTION_GROUPS.map(group => h('optgroup', { label: group.label },
        h('option', { value: group.prefix, text: `${group.label} (tümü)` }),
        group.actions.map(key => h('option', { value: key, text: ACTION_LABELS[key] })))));
    const from = field({ label: 'Başlangıç tarihi', name: 'from', type: 'date' });
    const to = field({ label: 'Bitiş tarihi', name: 'to', type: 'date' });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Filtrele' });
    const clear = h('button', { class: 'btn', type: 'button', text: 'Filtreleri temizle' });
    const form = h('form', { class: 'card audit-filters', novalidate: true, 'aria-label': 'İşlem geçmişi filtreleri' },
        person.el, action.el, from.el, to.el, h('div', { class: 'form-actions' }, submit, clear));
    const results = h('div', { class: 'audit-results' });
    const prev = h('button', { class: 'btn btn-sm', type: 'button', text: '‹ Önceki' });
    const next = h('button', { class: 'btn btn-sm', type: 'button', text: 'Sonraki ›' });
    const pageLabel = h('span', { class: 'audit-page', role: 'status' });
    const pager = h('div', { class: 'audit-pager', hidden: true }, prev, pageLabel, next);

    container.append(
        h('div', { class: 'page-head' }, h('h1', { text: 'İşlem geçmişi' })),
        h('p', { class: 'dash-scope', text: allBranches ? 'Tüm şubeler ve işletme geneli' : `${branch?.name ?? ''} şubesi` }),
        form, results, pager);

    /* ---------- Kişi listesi ---------- */
    function refreshPeople(extra = []) {
        const selected = person.input.value;
        for (const item of extra) if (item?.id && !people.has(item.id)) people.set(item.id, item.name);
        const sorted = [...people].sort((a, b) => a[1].localeCompare(b[1], 'tr'));
        person.input.replaceChildren(h('option', { value: '', text: 'Herkes' }), ...sorted.map(([id, name]) => h('option', { value: id, text: name })));
        person.input.value = people.has(selected) ? selected : '';
    }
    // Kişi listesi yalnızca personel yönetimi yetkisi olanlara açıktır (gym_staff_list). Diğerlerinde görülen kişiler eklenir.
    if (isOwner() || can('staff.manage')) {
        api.rpc('gym_staff_list', { branch_id: branchId, limit: 200 }).then(data => {
            if (alive) refreshPeople((data?.items ?? []).map(item => item.staff));
        }).catch(() => { /* liste alınamazsa süzgeç görülen kişilerle çalışır */ });
    }

    /* ---------- Sorgu ---------- */
    let applied = { actor: '', action: '', from: '', to: '' };
    let cursors = [null];          // cursors[i] = i. sayfanın cursor'ı
    let page = 0;
    let nextCursor = null;

    function validate() {
        from.clearError(); to.clearError();
        if (from.input.value && to.input.value && to.input.value < from.input.value) {
            to.setError('Bitiş tarihi başlangıçtan önce olamaz.');
            to.input.focus();
            return false;
        }
        return true;
    }

    function params() {
        const body = { branch_id: branchId, limit: PAGE_SIZE, cursor: cursors[page] };
        if (applied.actor) body.actor_id = applied.actor;
        if (applied.action) body.action = applied.action;
        if (applied.from) body.from = dayStart(applied.from).toISOString();
        if (applied.to) body.to = new Date(dayStart(applied.to).getTime() + DAY_MS).toISOString();   // bitiş günü dahil, "to" hariç
        return body;
    }

    const hasFilter = () => Boolean(applied.actor || applied.action || applied.from || applied.to);

    function load() {
        pager.hidden = true;
        return loadView(results, async () => {
            const [data, names] = await Promise.all([api.rpc('gym_audit_log', params()), loadPermissionNames()]);
            return { ...data, names };
        }, {
            loading: { lines: 6 },
            isEmpty: data => !data.items?.length,
            empty: () => (hasFilter() && page === 0
                ? { icon: '🔍', title: 'Bu filtrelerle kayıt bulunamadı.', message: 'Tarih aralığını genişletmeyi veya filtreleri temizlemeyi deneyin.', action: { label: 'Filtreleri temizle', onClick: resetFilters } }
                : { icon: '📜', title: 'Henüz işlem kaydı yok.', message: 'Personel, şube ve ayar işlemleri yapıldıkça burada görünür.' }),
            render: (data, el) => {
                if (!alive) return;
                refreshPeople(data.items.map(item => item.actor));
                el.append(h('ul', { class: 'card audit-list', 'aria-label': 'İşlemler' },
                    data.items.map(entry => auditRow(entry, { withBranch: allBranches, detail: permissionDetail(entry, data.names) }))));
                nextCursor = data.next_cursor ?? null;
                prev.disabled = page === 0;
                next.disabled = !nextCursor;
                pageLabel.textContent = `Sayfa ${page + 1}`;
                pager.hidden = page === 0 && !nextCursor;
            },
        });
    }

    function applyFilters() {
        if (!validate()) return Promise.resolve();
        applied = { actor: person.input.value, action: action.input.value, from: from.input.value, to: to.input.value };
        cursors = [null]; page = 0; nextCursor = null;
        return load();
    }

    function resetFilters() {
        form.reset();
        person.clearError(); to.clearError();
        void applyFilters();
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        void withBusy(submit, applyFilters);
    });
    clear.addEventListener('click', resetFilters);
    next.addEventListener('click', () => {
        if (!nextCursor) return;
        cursors[page + 1] = nextCursor;
        page += 1;
        void load().then(() => results.scrollIntoView({ block: 'start' }));
    });
    prev.addEventListener('click', () => {
        if (page === 0) return;
        page -= 1;
        void load().then(() => results.scrollIntoView({ block: 'start' }));
    });

    void load();
    return () => { alive = false; };
}
