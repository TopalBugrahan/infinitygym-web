// #/personel/yeni: yeni personel formu (W1.3). API-Sozlesmesi.md 6.5.1 staff-create; GB 3.2, 2.3, 2.4.
// Ön doldurma (isteğe bağlı sorgu): #/personel/yeni?sube=<şube kimliği>&unvan=branch_manager  (W1.5 "Yönetici ata" bunu kullanabilir)
import { api } from '../api/client.js';
import { state, can, isOwner, clearDirty, markDirty } from '../state.js';
import { refresh } from '../router.js';
import { h, uid } from '../ui/dom.js';
import { field, applyFieldErrors, trackDirty } from '../ui/form.js';
import { busyButton } from '../ui/busy-button.js';
import { confirmDialog } from '../ui/dialog.js';
import { emptyView } from '../ui/empty.js';
import { errorView } from '../ui/error.js';
import { showLoading } from '../ui/skeleton.js';
import { toast } from '../ui/toast.js';
import {
    loadCatalog, manageableBranches, titlePermissionPicker, passwordField, errorSlot, requestIds, titleName,
    sensitiveConfirmText, copyText, fmtDateTime, fmtDate,
} from './personel-ortak.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default async function render({ container, query }) {
    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'Yeni personel' }), h('a', { class: 'btn', href: '#/personel', text: 'Listeye dön' })));
    const branches = manageableBranches();
    if (!can('staff.manage') || !branches.length) {
        container.append(emptyView({ icon: '🔒', title: 'Personel ekleyemezsiniz', message: 'Personel eklemek için personel yönetimi yetkisi gerekir.' }));
        return undefined;
    }
    const holder = h('div');
    container.append(holder);
    const stop = showLoading(holder);
    let catalog;
    try { catalog = await loadCatalog(); } catch (error) {
        stop();
        holder.replaceChildren(errorView(error, { onRetry: () => refresh() }));
        return undefined;
    }
    stop();

    const name = field({ label: 'Ad soyad', name: 'name', required: true, maxlength: 80, autocomplete: 'off' });
    const email = field({ label: 'E-posta', name: 'email', type: 'email', required: true, maxlength: 254, autocomplete: 'off', hint: 'Personel bu e-posta ile giriş yapar. Panel e-posta göndermez.' });
    const password = passwordField();

    /* Şubeler */
    const preselect = new Set([query.sube, !state.allBranches && state.branchId].filter(Boolean));
    const branchBoxes = branches.map(branch => {
        const id = uid('branch');
        const box = h('input', { type: 'checkbox', id, name: 'branch', value: branch.id, checked: branches.length === 1 || preselect.has(branch.id) });
        return { branch, box, el: h('div', { class: 'perm-item' }, box, h('label', { for: id, text: branch.name })) };
    });
    const branchError = h('div', { class: 'field-error', role: 'alert', hidden: true });
    const branchSet = h('fieldset', { class: 'perm-group' }, h('legend', { text: 'Şubeler *' }),
        h('p', { class: 'field-hint', text: isOwner() ? 'Seçtiğiniz her şubede aynı unvan ve yetkilerle görev verilir.' : 'Yalnızca personel yönetimi yetkiniz olan şubelere ekleyebilirsiniz.' }),
        branchBoxes.map(item => item.el), branchError);
    const selectedBranchIds = () => branchBoxes.filter(item => item.box.checked).map(item => item.branch.id);

    const picker = titlePermissionPicker({ catalog, getBranchIds: selectedBranchIds, getName: () => name.input.value, initialTitle: query.unvan ?? '' });
    for (const item of branchBoxes) item.box.addEventListener('change', () => picker.refresh());
    name.input.addEventListener('input', () => picker.refreshHints());

    const startsOn = field({ label: 'Başlangıç tarihi', name: 'starts_on', type: 'date', hint: 'Boş bırakırsanız bugün başlar.' });
    const endsOn = field({ label: 'Bitiş tarihi', name: 'ends_on', type: 'date', hint: 'İsteğe bağlı.' });

    const slot = errorSlot();
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Personeli oluştur' });
    const form = h('form', { class: 'card staff-form', novalidate: true, 'aria-label': 'Yeni personel formu' },
        slot.el, name.el, email.el, password.el, branchSet, picker.el, h('div', { class: 'date-row' }, startsOn.el, endsOn.el),
        h('div', { class: 'form-actions' }, submit, h('a', { class: 'btn', href: '#/personel', text: 'Vazgeç' })));
    form.addEventListener('submit', event => event.preventDefault());
    const track = trackDirty(form, 'personel-yeni');
    holder.append(form);

    const ids = requestIds();
    const fieldMap = { name, email, temp_password: password, password, starts_on: startsOn, ends_on: endsOn };

    function validate() {
        for (const item of Object.values(fieldMap)) item.clearError();
        branchError.hidden = true;
        let first = null;
        const bad = (control, message) => { control.setError(message); first ??= control; };
        const nameValue = name.input.value.trim();
        if (!nameValue) bad(name, 'Ad soyad boş bırakılamaz.');
        else if (nameValue.length > 80) bad(name, 'En çok 80 karakter olabilir.');
        const emailValue = email.input.value.trim();
        if (!EMAIL.test(emailValue) || emailValue.length > 254) bad(email, 'Geçerli bir e-posta girin.');
        if (password.input.value.length < 10) bad(password, 'Şifre en az 10 karakter olmalı.');
        if (!selectedBranchIds().length) { branchError.textContent = 'En az bir şube seçin.'; branchError.hidden = false; first ??= { input: branchBoxes[0].box }; }
        const { title } = picker.value();
        if (!title) { picker.title.setError('Unvan seçin.'); first ??= picker.title; } else picker.title.clearError();
        if (startsOn.input.value && endsOn.input.value && endsOn.input.value < startsOn.input.value) bad(endsOn, 'Bitiş tarihi başlangıçtan önce olamaz.');
        first?.input.focus();
        return !first;
    }

    busyButton(submit, async () => {
        slot.clear();
        if (!validate()) return;
        const { title, permissions } = picker.value();
        const body = {
            name: name.input.value.trim(),
            email: email.input.value.trim().toLowerCase(),
            temp_password: password.input.value,
            assignments: selectedBranchIds().map(branchId => ({
                branch_id: branchId, title, permissions, starts_on: startsOn.input.value || null, ends_on: endsOn.input.value || null,
            })),
        };
        const branchNames = body.assignments.map(item => branches.find(branch => branch.id === item.branch_id)?.name).join(', ');
        const sensitive = picker.manuallyOpenedSensitive();
        const ok = await confirmDialog({
            title: 'Personel oluşturulsun mu?',
            message: `${body.name} (${body.email}) için ${branchNames} şubesinde "${titleName(title, catalog)}" görevi ve ${permissions.length} yetki verilecek. Geçici şifre bir kez gösterilecek.${sensitive.length ? ` ${sensitiveConfirmText(sensitive, catalog, body.name)}` : ''}`,
            confirmLabel: 'Oluştur',
        });
        if (!ok) return;
        try {
            const result = await api.fn('staff-create', { request_id: ids.for(body), ...body });
            track.clear();
            showSuccess(result, body.temp_password);
        } catch (error) {
            showError(error);
        }
    }, { save: true });

    function showError(error) {
        if (error.kind === 'validation') {
            const rest = applyFieldErrors(error, fieldMap);
            if (error.code === 'weak_password') password.setError(error.userMessage);
            else if (error.code === 'invalid_dates') endsOn.setError(error.userMessage);
            slot.show(rest.length || error.code !== 'validation_failed' ? error.userMessage : 'Girilen bilgileri kontrol edin.');
        } else if (error.code === 'email_in_use_staff' || error.code === 'email_in_use_member') {
            email.setError(error.userMessage);
            email.input.focus();
        } else if (error.code === 'request_id_conflict') {
            ids.renew();
            slot.show(error.userMessage);
        } else if (error.kind === 'forbidden' && error.code === 'permission_denied') {
            slot.show('Bu şubede bu yetkiyle personel ekleme yetkiniz yok.');
        } else if (error.kind === 'session' || error.kind === 'account') {
            // js/app.js oturum bitişini yönetir
        } else {
            slot.show(error.userMessage);
        }
    }

    function showSuccess(result, tempPassword) {
        markDirty('personel-sifre');   // şifre iletilene kadar sayfadan ayrılırken uyarı çıkar
        const input = h('input', { class: 'secret-input', type: 'text', value: tempPassword, readonly: true, 'aria-label': 'Geçici şifre', spellcheck: 'false' });
        const sent = h('input', { type: 'checkbox', id: uid('sent') });
        sent.addEventListener('change', () => { if (sent.checked) clearDirty('personel-sifre'); else markDirty('personel-sifre'); });
        const rows = result.assignments.map(item => h('li', { text: `${item.branch_name ?? 'Tüm işletme'} · ${titleName(item.title, catalog)} · ${item.permission_count} / ${catalog.total} yetki · başlangıç ${fmtDate(item.starts_on)}` }));
        holder.replaceChildren(h('section', { class: 'card success-card', 'aria-live': 'polite' },
            h('h2', { text: `${result.staff.name} için hesap oluşturuldu` }),
            h('p', { class: 'inline-note', role: 'alert', text: 'Bu şifreyi personele iletin. Şifre bir daha gösterilmeyecek.' }),
            h('div', { class: 'secret-row' }, input, h('button', { class: 'btn', type: 'button', text: 'Kopyala', on: { click: () => copyText(tempPassword, input) } })),
            h('p', { class: 'field-hint', text: `E-posta: ${result.staff.email}. Şifre ${fmtDateTime(result.temp_password_expires_at)} tarihine kadar geçerlidir; personel ilk girişte yeni şifre belirler.` }),
            h('ul', { class: 'menu-list' }, rows),
            h('div', { class: 'field' }, h('div', { class: 'perm-item' }, sent, h('label', { for: sent.id, text: 'Şifreyi personele ilettim' }))),
            h('div', { class: 'form-actions' },
                h('a', { class: 'btn btn-primary', href: `#/personel/${encodeURIComponent(result.staff.id)}`, text: 'Personel sayfasına git' }),
                h('button', { class: 'btn', type: 'button', text: 'Yeni personel ekle', on: { click: () => { input.value = ''; refresh(); } } }),
                h('a', { class: 'btn', href: '#/personel', text: 'Listeye dön' }))));
        toast.success('Personel oluşturuldu.');
        input.select();
    }

    return () => { clearDirty('personel-yeni'); clearDirty('personel-sifre'); };
}
