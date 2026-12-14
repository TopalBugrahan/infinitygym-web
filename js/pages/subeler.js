// Şubeler listesi (#/subeler, yalnızca owner). GB 5.3: ad, durum, yöneticiler (yoksa "Owner yönetiyor"), personel sayısı, aktif üye sayısı.
import { isOwner } from '../state.js';
import { go } from '../router.js';
import { h } from '../ui/dom.js';
import { badge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';
import { loadView } from '../ui/view.js';
import { toast } from '../ui/toast.js';
import { confirmDialog } from '../ui/dialog.js';
import { errorView } from '../ui/error.js';
import { listBranches, businessTimezone, branchForm, openModal, refreshSession, branchStatusBadge } from './sube-ortak.js';

export function managersCell(branch) {
    if (!branch.managers.length) return badge('Owner yönetiyor', 'info');
    return h('span', { class: 'chip-row' }, branch.managers.map(item => badge(item.name, 'accent')));
}

export default function render({ container }) {
    if (!isOwner()) { container.append(errorView({ kind: 'forbidden', code: 'owner_only' })); return undefined; }

    const addButton = h('button', { class: 'btn btn-primary', type: 'button', 'data-save': '', text: 'Yeni şube' });
    const body = h('div', {});
    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'Şubeler' }), addButton), body);

    async function reload() {
        return loadView(body, () => listBranches(true), {
            isEmpty: branches => branches.length === 0,
            empty: () => ({ title: 'Henüz şube yok', message: 'İlk şubenizi ekleyerek başlayın.', action: { label: 'Kurulumu aç', href: '#/kurulum' } }),
            render: branches => {
                body.append(dataTable({
                    caption: 'Şubeler',
                    rowKey: 'id',
                    rows: branches,
                    columns: [
                        { label: 'Şube', render: branch => h('a', { href: `#/subeler/${encodeURIComponent(branch.id)}`, class: 'strong-link', text: branch.name }) },
                        { label: 'Durum', render: branch => branchStatusBadge(branch.status) },
                        { label: 'Yöneticiler', render: managersCell },
                        { label: 'Personel', key: 'staff_count', align: 'end' },
                        { label: 'Aktif üye', key: 'active_member_count', align: 'end' },
                        { label: 'İşlem', render: branch => h('span', { class: 'row-actions' },
                            h('button', { class: 'btn btn-sm', type: 'button', text: 'Düzenle', 'aria-label': `${branch.name} şubesini düzenle`, on: { click: () => edit(branch) } }),
                            h('a', { class: 'btn btn-sm', href: `#/subeler/${encodeURIComponent(branch.id)}`, text: 'Detay', 'aria-label': `${branch.name} şube detayı` })) },
                    ],
                }));
                body.append(h('p', { class: 'field-hint', text: 'Yöneticisi olmayan şubeyi owner yönetir. Bu bir hata değil, bilgi etiketidir.' }));
                body.dataset.count = String(branches.length);
            },
        });
    }

    async function edit(branch) {
        const saved = await openModal({
            title: `${branch.name} şubesini düzenle`,
            build: close => branchForm({ branch, onSaved: result => close(result), onCancel: () => close(null) }),
        });
        if (!saved) return;
        toast.success('Şube kaydedildi.');
        await refreshSession().catch(() => {});
        await reload();
    }

    addButton.addEventListener('click', async () => {
        const before = Number(body.dataset.count ?? 0);
        const timezone = await businessTimezone();
        const saved = await openModal({
            title: 'Yeni şube',
            build: close => branchForm({ defaultTimezone: timezone, onSaved: result => close(result), onCancel: () => close(null) }),
        });
        if (!saved) return;
        toast.success('Şube eklendi.');
        await refreshSession().catch(() => {});
        await reload();
        if (before >= 1) {
            const assign = await confirmDialog({
                title: 'Yeni şube için yönetici atamak ister misiniz?',
                message: `${saved.name} şubesini şimdilik siz yönetiyorsunuz. İsterseniz bir şube yöneticisi atayabilirsiniz; bunu sonra da yapabilirsiniz.`,
                confirmLabel: 'Yönetici ata', cancelLabel: 'Şimdilik hayır',
            });
            if (assign) go(`#/subeler/${encodeURIComponent(saved.id)}`);
        }
    });

    void reload();
    return undefined;
}
