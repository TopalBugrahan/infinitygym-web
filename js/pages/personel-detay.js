// #/personel/:id: personel detayı (W1.3). API-Sozlesmesi.md 6.2.2, 6.2.3, 6.2.4, 6.5.2, 6.5.3; GB 3.4, 5.2.
// Sekmeler: Görevler, Yetkiler (W1.4 doldurur: <div id="yetkiler-sekmesi">), İşlem geçmişi.
import { api } from '../api/client.js';
import { state, isOwner } from '../state.js';
import { h, uid } from '../ui/dom.js';
import { statusBadge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';
import { field, applyFieldErrors } from '../ui/form.js';
import { busyButton } from '../ui/busy-button.js';
import { confirmDialog } from '../ui/dialog.js';
import { loadView } from '../ui/view.js';
import { toast } from '../ui/toast.js';
import {
    loadCatalog, titleName, countLabel, fmtDate, fmtDateTime, manageableBranches, canManageBranch, hasPermissionAnywhere,
    isProtectedAssignment, titlePermissionPicker, passwordField, formDialog, requestIds, showPasswordOnce, sensitiveConfirmText,
} from './personel-ortak.js';

/**
 * W1.4 BAĞLANTI NOKTASI. "Yetkiler" sekmesinin içeriği buraya kurulur.
 *   host      <div id="yetkiler-sekmesi" data-staff-id="..."> (sekme paneli; içini W1.4 doldurur)
 *   baglam    { staff, assignments, catalog, isSelf, reload }   (reload() sayfa verisini yeniden yükler)
 * W1.4 yalnızca bu fonksiyonun gövdesini değiştirir (veya kendi modülünü import edip burada çağırır).
 */
function yetkilerSekmesiniKur(host, _baglam) {
    host.replaceChildren(h('p', { class: 'field-hint', text: 'Yetki ekranı bu sekmede yer alacak. (Yer tutucu · W1.4)' }));
}

const TABS = [['gorevler', 'Görevler'], ['yetkiler', 'Yetkiler'], ['gecmis', 'İşlem geçmişi']];

export default async function render({ container, params }) {
    const staffId = params.id;
    const holder = h('div');
    container.append(holder);
    let activeTab = 'gorevler';
    const ids = new Map();   // işlem anahtarı -> requestIds (aynı niyetin tekrarı aynı request_id'yi kullanır)
    const idsFor = key => { if (!ids.has(key)) ids.set(key, requestIds()); return ids.get(key); };

    const load = () => loadView(holder, async () => {
        const [catalog, detail] = await Promise.all([loadCatalog(), api.rpc('gym_staff_detail', { staff_id: staffId })]);
        return { catalog, ...detail };
    }, { render: data => draw(data) });

    function draw({ catalog, staff, assignments, recent_audit: audit }) {
        const isSelf = staff.id === state.session.user.id;
        const reload = () => load();
        const live = assignments.filter(item => item.status !== 'ended');
        const protectedTarget = live.some(isProtectedAssignment);

        /* Başlık ve kişi işlemleri */
        const addButton = h('button', { class: 'btn btn-primary', type: 'button', text: 'Görev ekle' });
        const resetButton = h('button', { class: 'btn', type: 'button', text: 'Geçici şifre ata' });
        const disableButton = h('button', { class: 'btn btn-danger', type: 'button', text: 'Hesabı devre dışı bırak' });
        const reasons = [];
        const canAdd = isOwner() || manageableBranches().length > 0;
        if (isSelf) {
            addButton.disabled = true; addButton.title = 'Kendi görevlerinizi değiştiremezsiniz.';
            resetButton.disabled = true; resetButton.title = 'Kendi şifrenizi buradan değiştiremezsiniz. Hesabım sayfasını kullanın.';
            reasons.push('Kendi görev ve şifrenizi bu sayfadan değiştiremezsiniz.');
        } else {
            if (!canAdd) { addButton.disabled = true; addButton.title = 'Görev eklemek için personel yönetimi yetkisi gerekir.'; }
            if (staff.status === 'disabled') { resetButton.disabled = true; resetButton.title = 'Hesap devre dışı.'; }
            else if (protectedTarget) {
                resetButton.disabled = true; resetButton.title = 'Şube yöneticisi veya işletme yöneticisinin şifresini yalnızca işletme yöneticisi sıfırlayabilir.';
                reasons.push('Şube yöneticisi veya işletme yöneticisi görevindeki kişileri yalnızca işletme yöneticisi düzenleyebilir.');
            }
        }
        busyButton(addButton, () => addAssignment(), { save: true });
        busyButton(resetButton, () => resetPassword(), { save: true });
        busyButton(disableButton, () => disableAccount(), { save: true });
        const actions = h('div', { class: 'demo-row', role: 'group', 'aria-label': 'Kişi işlemleri' },
            addButton, resetButton, isOwner() && !isSelf && staff.status !== 'disabled' && disableButton);

        /* Görevler */
        const columns = [
            { label: 'Şube', render: item => item.branch_name ?? 'Tüm işletme' },
            { label: 'Unvan', render: item => titleName(item.title, catalog) },
            { label: 'Yetki', align: 'end', render: item => countLabel(item.permission_count, catalog) },
            { label: 'Başlangıç', render: item => fmtDate(item.starts_on) },
            { label: 'Bitiş', render: item => (item.ended_at ? fmtDateTime(item.ended_at) : fmtDate(item.ends_on)) },
            { label: 'Durum', render: item => statusBadge(item.status) },
            { label: 'İşlem', render: item => endButton(item) },
        ];
        const tasks = assignments.length
            ? dataTable({ caption: 'Görevler', columns, rows: assignments })
            : h('p', { class: 'field-hint', text: 'Bu kişinin görüntüleyebildiğiniz bir görevi yok.' });

        function endButton(item) {
            if (item.status === 'ended') return '·';
            const allowed = !isSelf && (item.branch_id ? canManageBranch(item.branch_id) : isOwner()) && !isProtectedAssignment(item);
            const button = h('button', { class: 'btn btn-sm', type: 'button', text: 'Görevden al', 'aria-label': `Görevden al: ${item.branch_name ?? 'Tüm işletme'} · ${titleName(item.title, catalog)}` });
            if (!allowed) {
                button.disabled = true;
                button.title = isSelf ? 'Kendi görevinizi sonlandıramazsınız.' : 'Bu görevi yalnızca işletme yöneticisi sonlandırabilir.';
                return button;
            }
            return busyButton(button, () => endAssignment(item), { save: true });
        }

        /* Sekmeler */
        const yetkilerHost = h('div', { id: 'yetkiler-sekmesi', dataset: { staffId: staff.id } });
        yetkilerSekmesiniKur(yetkilerHost, { staff, assignments, catalog, isSelf, reload });
        const panels = {
            gorevler: tasks,
            yetkiler: yetkilerHost,
            gecmis: auditPanel(audit),
        };
        const tabs = tabList(panels);

        holder.replaceChildren(
            h('p', {}, h('a', { href: '#/personel', text: '← Personel listesi' })),
            h('div', { class: 'page-head' }, h('h1', { text: staff.name }), statusBadge(staff.status)),
            h('p', { class: 'field-hint', text: `${staff.email} · Hesap açılış: ${fmtDateTime(staff.created_at)}` }),
            ...reasons.map(text => h('p', { class: 'inline-note info', text })),
            actions, tabs);

        /* ---- İşlemler ---- */

        async function endAssignment(item) {
            const where = item.branch_name ?? 'tüm işletmede';
            const ok = await confirmDialog({
                title: 'Görevden alınsın mı?',
                message: `${staff.name} kişisinin ${where} ${titleName(item.title, catalog)} görevi sona erecek. Kişi o şubede hemen işlem yapamaz hâle gelir. Kayıt silinmez, geçmişte kalır.`,
                confirmLabel: 'Görevden al', danger: true,
            });
            if (!ok) return;
            const body = { assignment_id: item.id };
            try {
                await api.rpc('gym_end_assignment', { request_id: idsFor(`end:${item.id}`).for(body), ...body });
                toast.success('Görev sona erdirildi.');
                await reload();
            } catch (error) { await writeError(error); }
        }

        async function addAssignment() {
            const taken = new Set(live.map(item => item.branch_id));
            const options = (isOwner() ? state.session.branches : manageableBranches()).filter(branch => !taken.has(branch.id));
            if (!options.length && !isOwner()) { toast.info('Yönettiğiniz şubelerin hepsinde bu kişinin zaten görevi var.'); return; }
            const branch = field({ label: 'Şube', name: 'branch_id', required: true, options: [{ value: '', label: 'Şube seçin' }, ...options.map(item => ({ value: item.id, label: item.name }))] });
            const picker = titlePermissionPicker({ catalog, getBranchIds: () => (branch.input.value ? [branch.input.value] : []), getName: () => staff.name, includeOwner: true });
            branch.input.addEventListener('change', () => picker.refresh());
            picker.title.input.addEventListener('change', () => { branch.el.hidden = picker.value().title === 'owner'; });
            const startsOn = field({ label: 'Başlangıç tarihi', name: 'starts_on', type: 'date', hint: 'Boş bırakırsanız bugün başlar.' });
            const endsOn = field({ label: 'Bitiş tarihi', name: 'ends_on', type: 'date', hint: 'İsteğe bağlı.' });
            const map = { branch_id: branch, title: picker.title, starts_on: startsOn, ends_on: endsOn };
            const requestKey = idsFor('add');
            await formDialog({
                title: 'Görev ekle', intro: `${staff.name} için yeni bir şubede görev verin.`, submitLabel: 'Görevi ver',
                content: h('div', {}, branch.el, picker.el, startsOn.el, endsOn.el),
                async onSubmit() {
                    const { title, permissions } = picker.value();
                    for (const control of Object.values(map)) control.clearError();
                    if (title !== 'owner' && !branch.input.value) { branch.setError('Şube seçin.'); branch.input.focus(); return false; }
                    if (!title) { picker.title.setError('Unvan seçin.'); picker.title.input.focus(); return false; }
                    if (startsOn.input.value && endsOn.input.value && endsOn.input.value < startsOn.input.value) { endsOn.setError('Bitiş tarihi başlangıçtan önce olamaz.'); return false; }
                    const sensitive = picker.manuallyOpenedSensitive();
                    const where = title === 'owner' ? 'tüm işletmede' : options.find(entry => entry.id === branch.input.value)?.name;
                    const ok = await confirmDialog({
                        title: 'Görev verilsin mi?',
                        message: `${staff.name} için ${where} ${titleName(title, catalog)} görevi verilecek${title === 'owner' ? '. İşletme yöneticisi 17 yetkinin tamamına sahip olur ve görevi yalnızca işletme yöneticisi alabilir' : ` (${permissions.length} yetki)`}.${sensitive.length ? ` ${sensitiveConfirmText(sensitive, catalog, staff.name)}` : ''}`,
                        confirmLabel: 'Görevi ver', danger: title === 'owner',
                    });
                    if (!ok) return false;
                    const body = { staff_id: staff.id, branch_id: title === 'owner' ? null : branch.input.value, title, permissions, starts_on: startsOn.input.value || null, ends_on: endsOn.input.value || null };
                    try {
                        await api.rpc('gym_add_assignment', { request_id: requestKey.for(body), ...body });
                    } catch (error) {
                        if (error.code === 'assignment_exists') { branch.setError(error.userMessage); return false; }
                        if (error.code === 'invalid_dates') { endsOn.setError(error.userMessage); return false; }
                        if (error.kind === 'validation' && Object.keys(error.fields).length) { applyFieldErrors(error, map); return false; }
                        if (error.code === 'request_id_conflict') requestKey.renew();
                        throw error;
                    }
                    toast.success('Görev verildi.');
                    return true;
                },
            }).then(done => done && reload());
        }

        async function resetPassword() {
            const password = passwordField();
            const requestKey = idsFor('reset');
            let issued = null;
            const done = await formDialog({
                title: 'Geçici şifre ata', intro: `${staff.name} için yeni bir geçici şifre belirlenir. Kişinin açık oturumları sonlanır ve ilk girişte yeni şifre belirlemesi gerekir.`,
                submitLabel: 'Şifreyi ata', content: password.el,
                async onSubmit() {
                    password.clearError();
                    const value = password.input.value;
                    if (value.length < 10) { password.setError('Şifre en az 10 karakter olmalı.'); password.input.focus(); return false; }
                    const ok = await confirmDialog({ title: 'Geçici şifre atansın mı?', message: `${staff.name} mevcut şifresiyle giriş yapamayacak ve tüm oturumları sonlanacak.`, confirmLabel: 'Şifreyi ata', danger: true });
                    if (!ok) return false;
                    const body = { staff_id: staff.id, temp_password: value };
                    try {
                        const result = await api.fn('staff-reset-password', { request_id: requestKey.for(body), ...body });
                        issued = { password: value, expiresAt: result.temp_password_expires_at };
                    } catch (error) {
                        if (error.code === 'weak_password' || (error.kind === 'validation' && error.fields.temp_password)) { password.setError(error.fields.temp_password ?? error.userMessage); return false; }
                        if (error.code === 'request_id_conflict') requestKey.renew();
                        throw error;
                    }
                    return true;
                },
            });
            if (!done || !issued) return;
            const shown = issued;
            issued = null;
            requestKey.renew();
            await showPasswordOnce({ title: 'Geçici şifre atandı', staffName: staff.name, password: shown.password, expiresAt: shown.expiresAt });
            await reload();
        }

        async function disableAccount() {
            const ok = await confirmDialog({
                title: 'Hesap devre dışı bırakılsın mı?',
                message: `${staff.name} bir daha giriş yapamaz ve açık oturumları hemen sonlanır. Görev kayıtları silinmez. Bu sürümde hesabı yeniden açma özelliği yoktur.`,
                confirmLabel: 'Devre dışı bırak', danger: true,
            });
            if (!ok) return;
            const body = { staff_id: staff.id };
            try {
                await api.fn('staff-disable', { request_id: idsFor('disable').for(body), ...body });
                toast.success('Hesap devre dışı bırakıldı.');
                await reload();
            } catch (error) { await writeError(error); }
        }

        /** 403 / 409 / 422 hataları: sade Türkçe toast; kayıt değiştiyse güncel veri yüklenir. */
        async function writeError(error) {
            if (error.kind === 'session' || error.kind === 'account') return;   // js/app.js yönetir
            if (error.code === 'request_id_conflict') ids.clear();
            const already = error.kind === 'validation' && /already_ended/.test(error.details ?? '');
            toast.error(already ? 'Bu görev zaten sona ermiş.' : error.userMessage);
            if (error.kind === 'notfound' || error.kind === 'conflict' || already) await reload();
        }
    }

    function tabList(panels) {
        const base = uid('tab');
        const buttons = TABS.map(([key, label]) => h('button', {
            class: 'tab', type: 'button', role: 'tab', id: `${base}-${key}`, 'aria-controls': `${base}-p-${key}`, text: label,
            on: { click: () => select(key) },
        }));
        const bodies = TABS.map(([key]) => h('div', { class: 'tab-panel', role: 'tabpanel', id: `${base}-p-${key}`, 'aria-labelledby': `${base}-${key}`, tabindex: '0' }, panels[key]));
        function select(key, focus = false) {
            activeTab = key;
            TABS.forEach(([tabKey], index) => {
                const on = tabKey === key;
                buttons[index].setAttribute('aria-selected', String(on));
                buttons[index].tabIndex = on ? 0 : -1;
                bodies[index].hidden = !on;
                if (on && focus) buttons[index].focus();
            });
        }
        const list = h('div', { class: 'tab-list', role: 'tablist', 'aria-label': 'Personel bölümleri' }, buttons);
        list.addEventListener('keydown', event => {
            const index = TABS.findIndex(([key]) => key === activeTab);
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (step) { event.preventDefault(); select(TABS[(index + step + TABS.length) % TABS.length][0], true); }
            if (event.key === 'Home') { event.preventDefault(); select(TABS[0][0], true); }
            if (event.key === 'End') { event.preventDefault(); select(TABS.at(-1)[0], true); }
        });
        select(activeTab);
        return h('div', { class: 'tabs' }, list, bodies);
    }

    function auditPanel(audit) {
        if (!hasPermissionAnywhere('audit.view')) return h('p', { class: 'field-hint', text: 'İşlem geçmişini görme yetkiniz yok.' });
        if (!audit.length) return h('p', { class: 'field-hint', text: 'Bu kişiyle ilgili işlem kaydı yok.' });
        return dataTable({
            caption: 'İşlem geçmişi',
            columns: [
                { label: 'Zaman', render: entry => fmtDateTime(entry.at) },
                { label: 'İşlem', render: entry => entry.label },
                { label: 'Yapan', render: entry => entry.actor?.name ?? 'Sistem' },
                { label: 'Şube', render: entry => entry.branch_name ?? '·' },
                { label: 'Kayıt', render: entry => entry.target_label ?? '·' },
            ],
            rows: audit,
        });
    }

    await load();
    return () => { holder.replaceChildren(); };
}
