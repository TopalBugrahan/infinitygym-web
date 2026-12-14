// #/personel: personel listesi (W1.3). API-Sozlesmesi.md 6.2.1 gym_staff_list.
// Şube kuralı: state.allBranches true ise branch_id null gider (yalnızca owner), değilse state.branchId.
import { api } from '../api/client.js';
import { rerender } from '../router.js';
import { state, can, isOwner } from '../state.js';
import { h } from '../ui/dom.js';
import { statusBadge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';
import { field } from '../ui/form.js';
import { emptyView } from '../ui/empty.js';
import { errorView } from '../ui/error.js';
import { showLoading } from '../ui/skeleton.js';
import { loadCatalog, openGroups, titleName, countLabel } from './personel-ortak.js';

const PAGE_SIZE = 50;
const STATUSES = [['', 'Tüm durumlar'], ['active', 'Aktif'], ['must_change_password', 'Şifre bekliyor'], ['inactive', 'Görevi yok'], ['disabled', 'Devre dışı']];

export default async function render({ container }) {
    const head = h('div', { class: 'page-head' }, h('h1', { text: 'Personel' }));
    container.append(head);

    if (!can('staff.manage')) {
        // Yalnızca audit.view olan kişi bu ucu çağıramaz (API-Sozlesmesi.md 6.2.1); işlem geçmişi W1.6'daki sayfadadır.
        container.append(emptyView({
            icon: '🔒', title: 'Personel listesini göremezsiniz',
            message: 'Personel listesi için personel yönetimi yetkisi gerekir. İşlem geçmişini işlem geçmişi sayfasından görebilirsiniz.',
        }));
        return undefined;
    }

    let catalog;
    const body = h('div');
    container.append(body);
    const stop = showLoading(body);
    try { catalog = await loadCatalog(); } catch (error) {
        stop();
        body.replaceChildren(errorView(error, { onRetry: () => rerender() }));
        return undefined;
    }
    stop();

    head.append(h('a', { class: 'btn btn-primary', href: '#/personel/yeni', text: 'Yeni personel' }));

    const allBranches = state.allBranches;
    const filters = { search: '', title: '', permission: '', status: '' };
    const search = field({ label: 'Ara', name: 'search', type: 'search', placeholder: 'Ad veya e-posta', autocomplete: 'off', maxlength: 80 });
    const titleSelect = field({ label: 'Unvan', name: 'title', options: [{ value: '', label: 'Tüm unvanlar' }, ...catalog.templates.map(item => ({ value: item.title, label: item.label })), ...(allBranches || isOwner() ? [{ value: 'owner', label: 'İşletme yöneticisi' }] : [])] });
    const permissionSelect = field({ label: 'Yetki', name: 'permission', options: [{ value: '', label: 'Tüm yetkiler' }, ...catalog.permissions.map(item => ({ value: item.key, label: item.name }))] });
    const statusSelect = field({ label: 'Durum', name: 'status', options: STATUSES.map(([value, label]) => ({ value, label })) });
    const bar = h('form', { class: 'filter-bar', role: 'search', 'aria-label': 'Personel filtreleri', on: { submit: event => event.preventDefault() } },
        search.el, titleSelect.el, permissionSelect.el, statusSelect.el);
    const results = h('div', { class: 'list-results', 'aria-live': 'polite' });
    body.append(bar, results);

    let rows = [];
    let cursor = null;
    let generation = 0;

    async function load({ more = false } = {}) {
        const mine = ++generation;
        if (!more) { rows = []; cursor = null; showLoading(results); }
        try {
            const response = await api.rpc('gym_staff_list', {
                branch_id: allBranches ? null : state.branchId,
                search: filters.search || null, title: filters.title || null, permission: filters.permission || null, status: filters.status || null,
                limit: PAGE_SIZE, cursor: more ? cursor : null,
            });
            if (mine !== generation) return;
            rows = rows.concat(response.items.flatMap(item => expand(item)));
            cursor = response.next_cursor;
            draw();
        } catch (error) {
            if (mine !== generation) return;
            results.replaceChildren(errorView(error, { onRetry: () => load() }));
        }
    }

    /** Owner "Tüm şubeler"de her görev ayrı satırdır; tek şubede kişi başına bir satır. Görevi olmayanlar tek satır. */
    function expand({ staff, assignments, other_assignment_count: other }) {
        if (!assignments.length) return [{ staff, assignment: null, other }];
        return assignments.map(assignment => ({ staff, assignment, other }));
    }

    function draw() {
        results.replaceChildren();
        const filtered = Object.values(filters).some(Boolean);
        if (!rows.length) {
            results.append(filtered
                ? emptyView({ icon: '🔎', title: 'Bu ölçüte uyan personel yok.', message: 'Aramayı veya filtreleri değiştirmeyi deneyin.', action: { label: 'Filtreleri temizle', onClick: clearFilters } })
                : emptyView({ title: 'Bu şubede henüz personel yok.', message: 'İlk personeli ekleyerek başlayın.', action: { label: 'Yeni personel', href: '#/personel/yeni' } }));
            return;
        }
        const columns = [
            { label: 'Ad', render: row => h('a', { href: `#/personel/${encodeURIComponent(row.staff.id)}`, text: row.staff.name }) },
            { label: 'E-posta', render: row => h('span', { class: 'cell-wrap', text: row.staff.email }) },
            ...(allBranches ? [{ label: 'Şube', render: row => (row.assignment ? (row.assignment.branch_name ?? 'Tüm işletme') : '·') }] : []),
            { label: 'Unvan', render: row => h('span', {}, row.assignment ? titleName(row.assignment.title, catalog) : '·', !allBranches && row.other > 0 && h('span', { class: 'field-hint', text: ` (+${row.other} diğer şube)` })) },
            { label: 'Yetki', align: 'end', render: row => (row.assignment ? countLabel(row.assignment.permission_count, catalog) : '·') },
            { label: 'Yetki grupları', render: row => groupIcons(row.assignment, catalog) },
            { label: 'Durum', render: row => statusBadge(row.staff.status) },
        ];
        results.append(
            h('p', { class: 'field-hint', text: `${rows.length} kayıt gösteriliyor${cursor ? ' (devamı var)' : ''}.` }),
            dataTable({ caption: 'Personel listesi', columns, rows }),
            cursor && h('div', { class: 'form-actions' }, h('button', { class: 'btn', type: 'button', text: 'Daha fazla göster', on: { click: event => { event.currentTarget.disabled = true; load({ more: true }); } } })));
    }

    function clearFilters() {
        Object.assign(filters, { search: '', title: '', permission: '', status: '' });
        search.input.value = ''; titleSelect.input.value = ''; permissionSelect.input.value = ''; statusSelect.input.value = '';
        load();
    }

    let timer = 0;
    search.input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => { filters.search = search.input.value.trim(); load(); }, 300);
    });
    for (const [key, control] of [['title', titleSelect], ['permission', permissionSelect], ['status', statusSelect]]) {
        control.input.addEventListener('change', () => { filters[key] = control.input.value; load(); });
    }

    await load();
    return () => { clearTimeout(timer); generation += 1; };
}

function groupIcons(assignment, catalog) {
    if (!assignment) return '·';
    const open = openGroups(assignment.permissions, catalog);
    if (!open.length) return h('span', { class: 'field-hint', text: 'Yok' });
    const names = open.map(group => group.name);
    return h('span', { class: 'group-icons', role: 'img', 'aria-label': `Açık gruplar: ${names.join(', ')}`, title: names.join(', ') },
        open.map(group => h('span', { 'aria-hidden': 'true', text: group.icon })));
}
