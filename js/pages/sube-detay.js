// Şube detayı (#/subeler/:id, yalnızca owner): bilgiler, yönetici ata / görevden al, personel listesi, pasife alma ve yeniden aktif etme.
import { isOwner } from '../state.js';
import { h, append } from '../ui/dom.js';
import { badge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';
import { loadView } from '../ui/view.js';
import { toast } from '../ui/toast.js';
import { confirmDialog, alertDialog, openDialog } from '../ui/dialog.js';
import { errorView } from '../ui/error.js';
import { emptyView } from '../ui/empty.js';
import {
    TITLE_LABELS, listBranches, listBranchStaff, branchForm, openModal, pickManager, endAssignment, previewBranchStatus,
    setBranchStatus, refreshSession, branchStatusBadge,
} from './sube-ortak.js';

const staffStatusBadge = status => ({
    active: badge('Aktif', 'ok'), must_change_password: badge('Şifre bekliyor', 'warn'), inactive: badge('Görevi yok'), disabled: badge('Devre dışı', 'danger'),
}[status] ?? badge(status));

export default function render({ container, params }) {
    if (!isOwner()) { container.append(errorView({ kind: 'forbidden', code: 'owner_only' })); return undefined; }
    const body = h('div', {});
    container.append(h('p', {}, h('a', { href: '#/subeler', text: '← Şubeler' })), body);

    const load = () => loadView(body, async () => {
        const branches = await listBranches(true);
        const branch = branches.find(item => item.id === params.id);
        if (!branch) return { branch: null, staff: [] };
        const staff = await listBranchStaff(branch.id);
        return { branch, staff };
    }, {
        isEmpty: data => !data.branch,
        empty: () => ({ title: 'Şube bulunamadı', message: 'Bu şube yok ya da işletmenize ait değil.', action: { label: 'Şubelere dön', href: '#/subeler' } }),
        render: data => draw(data),
    });

    async function changed() {
        await refreshSession().catch(() => {});
        await load();
    }

    function draw({ branch, staff }) {
        const active = branch.status === 'active';
        const managerRows = [];
        const rows = staff.map(item => {
            const assignment = (item.assignments ?? []).find(a => a.branch_id === branch.id);
            return { staff: item.staff, assignment };
        }).filter(row => row.assignment);
        for (const row of rows) if (row.assignment.title === 'branch_manager') managerRows.push(row);

        const editButton = h('button', { class: 'btn', type: 'button', text: 'Bilgileri düzenle', on: { click: () => edit(branch) } });
        const statusButton = active
            ? h('button', { class: 'btn btn-danger', type: 'button', 'data-save': '', text: 'Pasife al', on: { click: () => deactivate(branch) } })
            : h('button', { class: 'btn btn-primary', type: 'button', 'data-save': '', text: 'Yeniden aktif et', on: { click: () => reactivate(branch) } });

        append(body, [
            h('div', { class: 'page-head' }, h('h1', { text: branch.name }), branchStatusBadge(branch.status), editButton, statusButton),
            !active && h('p', { class: 'inline-note', role: 'status', text: 'Bu şube pasif. Yeni işlemlere kapalıdır, geçmiş kayıtlar okunabilir.' }),
            h('section', { class: 'card' },
                h('h2', { text: 'Bilgiler' }),
                h('dl', { class: 'info-grid' },
                    h('dt', { text: 'Adres' }), h('dd', { text: branch.address || 'Girilmemiş' }),
                    h('dt', { text: 'Takvim bölgesi' }), h('dd', { text: branch.timezone }),
                    h('dt', { text: 'Personel' }), h('dd', { text: String(branch.staff_count) }),
                    h('dt', { text: 'Aktif üye' }), h('dd', { text: String(branch.active_member_count) }))),
            h('section', { class: 'card', 'aria-labelledby': 'mgr-title' },
                h('div', { class: 'page-head' },
                    h('h2', { id: 'mgr-title', text: 'Şube yöneticileri' }),
                    h('button', { class: 'btn btn-primary', type: 'button', disabled: !active, text: 'Yönetici ata', on: { click: () => assign(branch) } })),
                managerRows.length === 0
                    ? h('p', {}, badge('Owner yönetiyor', 'info'), ' ', h('span', { class: 'field-hint', text: 'Bu şubede yönetici yok; şubeyi siz yönetiyorsunuz. Bu bir hata değil, bilgi etiketidir.' }))
                    : h('ul', { class: 'picker-list' }, managerRows.map(row => h('li', { class: 'picker-item' },
                        h('div', { class: 'picker-who' }, h('strong', { text: row.staff.name }), h('span', { class: 'field-hint', text: row.staff.email })),
                        h('button', { class: 'btn btn-sm', type: 'button', text: 'Görevden al', 'aria-label': `${row.staff.name} kişisini yöneticilikten al`, on: { click: () => removeManager(branch, row) } }))))),
            h('section', { class: 'card', 'aria-labelledby': 'staff-title' },
                h('div', { class: 'page-head' },
                    h('h2', { id: 'staff-title', text: 'Personel' }),
                    h('a', { class: 'btn', href: '#/personel', text: 'Personel sayfası' })),
                rows.length === 0
                    ? emptyView({ icon: '👥', title: 'Bu şubede henüz personel yok', message: 'Personel sayfasından görev ekleyebilirsiniz.' })
                    : dataTable({
                        caption: `${branch.name} personeli`, rowKey: 'id', rows: rows.map(row => ({ id: row.assignment.id, ...row })),
                        columns: [
                            { label: 'Ad', render: row => row.staff.name },
                            { label: 'E-posta', render: row => row.staff.email },
                            { label: 'Görev', render: row => TITLE_LABELS[row.assignment.title] ?? row.assignment.title },
                            { label: 'Yetki', align: 'end', render: row => String(row.assignment.permission_count) },
                            { label: 'Durum', render: row => staffStatusBadge(row.staff.status) },
                        ],
                    })),
        ]);
    }

    async function edit(branch) {
        const saved = await openModal({
            title: `${branch.name} şubesini düzenle`,
            build: close => branchForm({ branch, onSaved: result => close(result), onCancel: () => close(null) }),
        });
        if (!saved) return;
        toast.success('Şube kaydedildi.');
        await changed();
    }

    async function assign(branch) {
        const assignment = await pickManager({ branch });
        if (!assignment) return;
        toast.success('Şube yöneticisi atandı.');
        await changed();
    }

    async function removeManager(branch, row) {
        const ok = await confirmDialog({
            title: 'Yöneticilikten alınsın mı?',
            message: `${row.staff.name} kişisinin ${branch.name} şubesindeki görevi sona erecek ve bu şubedeki tüm yetkileri kapanacak.${branch.managers.length <= 1 ? ' Şubenin başka yöneticisi kalmadığı için şubeyi yeniden siz yöneteceksiniz.' : ''}`,
            confirmLabel: 'Görevden al', danger: true,
        });
        if (!ok) return;
        try {
            await endAssignment(row.assignment.id);
            toast.success('Görevden alındı.');
            await changed();
        } catch (error) {
            toast.error(error.userMessage);
        }
    }

    async function deactivate(branch) {
        let preview;
        try {
            preview = await previewBranchStatus(branch.id, 'inactive');
        } catch (error) {
            if (error.code === 'last_active_branch') await alertDialog({ title: 'Şube pasife alınamıyor', message: error.userMessage + ' Önce başka bir şube ekleyin veya aktif edin.' });
            else toast.error(error.userMessage);
            return;
        }
        const impact = preview.impact;
        const lines = h('ul', { class: 'impact-list' },
            h('li', { text: `${impact.active_assignments} personel görevi sona erecek.` }),
            h('li', { text: `${impact.staff_affected} kişi etkilenecek.` }),
            impact.staff_left_without_assignment > 0 && h('li', { text: `${impact.staff_left_without_assignment} kişinin başka görevi kalmayacağı için hesabı pasif olacak.` }),
            h('li', { text: `${impact.active_members} aktif üye var. Üyeler ve geçmiş kayıtlar silinmez; devir işlemleri sonraki aşamada eklenecek.` }));
        const ok = await openDialog({
            title: `${branch.name} şubesi pasife alınsın mı?`,
            body: h('div', {}, h('p', { text: 'Pasif şube yeni işlemlere kapanır. Aşağıdakiler olacak:' }), lines,
                h('p', { class: 'field-hint', text: 'Şubeyi sonra yeniden aktif edebilirsiniz ama sona eren görevler geri gelmez.' })),
            dismissValue: false,
            actions: [{ label: 'Vazgeç', value: false, autofocus: true }, { label: 'Pasife al', value: true, variant: 'danger' }],
        });
        if (!ok) return;
        try {
            await setBranchStatus(branch.id, 'inactive');
            toast.success('Şube pasife alındı.');
            await changed();
        } catch (error) {
            if (error.code === 'last_active_branch') await alertDialog({ title: 'Şube pasife alınamıyor', message: error.userMessage });
            else toast.error(error.userMessage);
        }
    }

    async function reactivate(branch) {
        const ok = await confirmDialog({
            title: `${branch.name} şubesi yeniden aktif edilsin mi?`,
            message: 'Pasife alınırken sona eren personel görevleri geri gelmez; gerekirse yeniden atamanız gerekir.',
            confirmLabel: 'Aktif et',
        });
        if (!ok) return;
        try {
            await setBranchStatus(branch.id, 'active');
            toast.success('Şube aktif edildi.');
            await changed();
        } catch (error) {
            toast.error(error.userMessage);
        }
    }

    void load();
    return undefined;
}
