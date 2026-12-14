// Şubeler, kurulum sihirbazı ve ayarlar sayfalarının ortak parçaları (W1.5): API sarmalayıcıları, form penceresi,
// şube formu ve "kişi seç / yönetici ata" penceresi. Kullanıcı verisi yalnızca textContent ile basılır.
import { api } from '../api/client.js';
import { state, setSession } from '../state.js';
import { h, uid } from '../ui/dom.js';
import { field, applyFieldErrors } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { withBusy } from '../ui/busy-button.js';
import { badge } from '../ui/badge.js';

export const TITLE_LABELS = {
    owner: 'İşletme yöneticisi', branch_manager: 'Şube yöneticisi', receptionist: 'Resepsiyon', trainer: 'Antrenör', custom: 'Özel yetki',
};
export const DEFAULT_TIMEZONE = 'Europe/Istanbul';

/* ---------- İstek kimliği: aynı niyetin tekrarı aynı request_id'yi kullanır (API-Sozlesmesi.md 1.2) ---------- */

const pending = new Map();
export function requestId(scope, payload) {
    const key = JSON.stringify(payload);
    const current = pending.get(scope);
    if (current && current.key === key) return current.id;
    const id = api.newRequestId();
    pending.set(scope, { key, id });
    return id;
}
export const requestDone = scope => { pending.delete(scope); };

/* ---------- API sarmalayıcıları ---------- */

export const listBranches = async (includeInactive = true) => (await api.rpc('gym_branch_list', { include_inactive: includeInactive })).branches;
export const getSetupState = () => api.rpc('gym_setup_state');

export async function saveBranch(branch, values) {
    const body = { branch_id: branch?.id ?? null, name: values.name, address: values.address || null, timezone: values.timezone || null };
    const scope = `branch:${body.branch_id ?? 'new'}`;
    const result = await api.rpc('gym_save_branch', { request_id: requestId(scope, body), ...body });
    requestDone(scope);
    return result;
}

export function previewBranchStatus(branchId, status) {
    return api.rpc('gym_set_branch_status', { request_id: api.newRequestId(), branch_id: branchId, status, dry_run: true });
}
export async function setBranchStatus(branchId, status) {
    const body = { branch_id: branchId, status };
    const scope = `status:${branchId}`;
    const result = await api.rpc('gym_set_branch_status', { request_id: requestId(scope, body), ...body });
    requestDone(scope);
    return result;
}

export async function saveSettings(changes) {
    const scope = 'settings';
    const result = await api.rpc('gym_save_business_settings', { request_id: requestId(scope, changes), changes });
    requestDone(scope);
    return result;
}

/** Yeni şubenin varsayılan takvim bölgesi: işletmenin varsayılanı, okunamazsa Europe/Istanbul. */
export async function businessTimezone() {
    try { return (await api.rpc('gym_business_settings')).default_timezone || DEFAULT_TIMEZONE; } catch { return DEFAULT_TIMEZONE; }
}

/** Oturum bağlamını yeniden okur (şube/işletme adı değişince menü ve şube seçici güncellensin). */
export async function refreshSession() {
    const context = await api.rpc('gym_staff_context');
    setSession(context, state.token);
}

/** Bir şubedeki aktif görevleri olan kişiler (gym_staff_list, kapsam = şube). */
export async function listBranchStaff(branchId) {
    const result = await api.rpc('gym_staff_list', { branch_id: branchId, limit: 200 });
    return result.items;
}

async function managerTemplate() {
    const catalog = await api.rpc('gym_permission_catalog');
    return catalog.templates.find(item => item.title === 'branch_manager')?.permissions ?? [];
}

/** Kişiyi şubeye "Şube yöneticisi" unvanı ve şablonun etkin yetkileriyle atar. */
export async function assignManager(staffId, branchId) {
    const permissions = await managerTemplate();
    const body = { staff_id: staffId, branch_id: branchId, title: 'branch_manager', permissions };
    const scope = `assign:${staffId}:${branchId}`;
    const result = await api.rpc('gym_add_assignment', { request_id: requestId(scope, body), ...body });
    requestDone(scope);
    return result;
}

export async function endAssignment(assignmentId) {
    const body = { assignment_id: assignmentId };
    const scope = `end:${assignmentId}`;
    const result = await api.rpc('gym_end_assignment', { request_id: requestId(scope, body), ...body });
    requestDone(scope);
    return result;
}

/* ---------- Hata yardımcıları ---------- */

/**
 * 422 alan hataları. Sözleşmede `details` bazen "alan: sebep", bazen yalnızca alan adı gelir (gym_save_branch);
 * ikinci durumda alana genel bir metin yazılır. Eşleşmeyen metinler dizi olarak döner.
 */
export function showFieldErrors(error, fields) {
    const known = { ...error };
    known.fields = { ...(error?.fields ?? {}) };
    if (!Object.keys(known.fields).length && typeof error?.details === 'string') {
        for (const part of error.details.split(/[;,\n]/)) {
            const name = part.trim();
            if (fields[name]) known.fields[name] = 'Bu alandaki değeri kontrol edin.';
        }
    }
    return applyFieldErrors(known, fields);
}

/* ---------- Pencere ---------- */

/** Kendi içeriği ve düğmeleri olan pencere. build(kapat) bir düğüm döner; kapat(değer) pencereyi kapatıp değeri verir. */
export function openModal({ title, build, wide = false }) {
    return new Promise(resolve => {
        const heading = h('h2', { text: title, id: uid('dlg') });
        const dialog = h('dialog', { class: `dialog ${wide ? 'dialog-wide' : ''}`.trim(), 'aria-labelledby': heading.id });
        let result = null;
        const close = value => { result = value ?? null; dialog.close(); };
        dialog.append(h('div', { class: 'dialog-body' }, heading, build(close)));
        dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
        document.body.append(dialog);
        dialog.showModal();
        dialog.querySelector('input:not([type=hidden]), select, textarea')?.focus();
    });
}

/* ---------- Şube formu ---------- */

let timezoneCache = null;
export function timezoneList(current) {
    if (!timezoneCache) {
        let zones = [];
        try { zones = Intl.supportedValuesOf('timeZone'); } catch { /* eski tarayıcı */ }
        if (!zones.length) zones = [DEFAULT_TIMEZONE, 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'UTC'];
        timezoneCache = zones;
    }
    return timezoneCache.includes(current) || !current ? timezoneCache : [current, ...timezoneCache];
}
export const timezoneOptions = current => timezoneList(current).map(zone => ({ value: zone, label: zone }));

/**
 * Şube ekleme/düzenleme formu. Durum burada değiştirilmez (gym_set_branch_status).
 * onSaved(branch) başarıdan sonra, onCancel() vazgeçilince çağrılır.
 */
export function branchForm({ branch = null, defaultTimezone = DEFAULT_TIMEZONE, onSaved, onCancel, submitLabel }) {
    const fields = {
        name: field({ label: 'Şube adı', name: 'name', required: true, maxlength: 80, value: branch?.name ?? '', autocomplete: 'off' }),
        address: field({ label: 'Adres', name: 'address', maxlength: 200, value: branch?.address ?? '', hint: 'İsteğe bağlı.', autocomplete: 'off' }),
        timezone: field({ label: 'Takvim bölgesi', name: 'timezone', options: timezoneOptions(branch?.timezone ?? defaultTimezone), value: branch?.timezone ?? defaultTimezone, hint: 'Saatler bu bölgeye göre hesaplanır.' }),
    };
    const general = h('div', { class: 'field-error', role: 'alert', hidden: true });
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', 'data-save': '', text: submitLabel ?? (branch ? 'Kaydet' : 'Şubeyi ekle') });
    const form = h('form', { class: 'branch-form', novalidate: true },
        fields.name.el, fields.address.el, fields.timezone.el, general,
        h('div', { class: 'form-actions' }, onCancel && h('button', { class: 'btn', type: 'button', text: 'Vazgeç', on: { click: onCancel } }), submit));

    form.addEventListener('submit', event => {
        event.preventDefault();
        void withBusy(submit, async () => {
            general.hidden = true;
            const values = { name: fields.name.input.value.trim(), address: fields.address.input.value.trim(), timezone: fields.timezone.input.value };
            Object.values(fields).forEach(item => item.clearError());
            if (!values.name) { fields.name.setError('Şube adı boş bırakılamaz.'); fields.name.input.focus(); return; }
            if (values.name.length > 80) { fields.name.setError('Şube adı en çok 80 karakter olabilir.'); fields.name.input.focus(); return; }
            if (values.address.length > 200) { fields.address.setError('Adres en çok 200 karakter olabilir.'); fields.address.input.focus(); return; }
            try {
                const saved = await saveBranch(branch, values);
                await onSaved?.(saved);
            } catch (error) {
                if (error.kind === 'validation') {
                    const rest = showFieldErrors(error, fields);
                    if (rest.length) { general.textContent = error.userMessage; general.hidden = false; }
                } else toast.error(error.userMessage);
            }
        });
    });
    return form;
}

/* ---------- Kişi seç ve yönetici ata ---------- */

/**
 * "Yönetici ata" penceresi: gym_staff_list ile arar, seçileni gym_add_assignment ile Şube yöneticisi olarak atar.
 * Atanırsa Assignment döner, vazgeçilirse null.
 */
export function pickManager({ branch }) {
    return openModal({
        title: `${branch.name} için yönetici ata`,
        wide: true,
        build: close => {
            const search = field({ label: 'Kişi ara', name: 'search', type: 'search', placeholder: 'Ad veya e-posta', autocomplete: 'off' });
            const list = h('ul', { class: 'picker-list' });
            const status = h('p', { class: 'field-hint', role: 'status' });
            const confirmBox = h('div', { class: 'picker-confirm', hidden: true });
            const root = h('div', {}, search.el, status, list, confirmBox,
                h('p', { class: 'field-hint' }, 'Listede yok mu? ',
                    h('a', { href: `#/personel/yeni?sube=${encodeURIComponent(branch.id)}&unvan=branch_manager`, text: 'Yeni kişi ekle', on: { click: () => close(null) } })),
                h('div', { class: 'dialog-actions picker-actions' }, h('button', { class: 'btn', type: 'button', text: 'Vazgeç', on: { click: () => close(null) } })));

            let counter = 0;
            async function load() {
                const mine = ++counter;
                status.textContent = 'Aranıyor...';
                try {
                    const result = await api.rpc('gym_staff_list', { branch_id: null, search: search.input.value.trim() || null, limit: 50 });
                    if (mine !== counter) return;
                    const items = result.items.filter(item => item.staff.id !== state.session.user.id && item.staff.status !== 'disabled' && !(item.assignments ?? []).some(a => a.title === 'owner'));
                    status.textContent = items.length ? '' : 'Eşleşen kişi bulunamadı.';
                    list.replaceChildren(...items.map(item => personRow(item)));
                } catch (error) {
                    if (mine !== counter) return;
                    status.textContent = error.userMessage;
                    list.replaceChildren();
                }
            }

            function personRow(item) {
                const here = (item.assignments ?? []).find(a => a.branch_id === branch.id);
                const others = (item.assignments ?? []).filter(a => a.branch_id !== branch.id).map(a => a.branch_name).filter(Boolean);
                const button = h('button', { class: 'btn btn-sm', type: 'button', disabled: Boolean(here), text: here ? 'Bu şubede görevi var' : 'Seç', on: { click: () => choose(item) } });
                return h('li', { class: 'picker-item' },
                    h('div', { class: 'picker-who' },
                        h('strong', { text: item.staff.name }),
                        h('span', { class: 'field-hint', text: item.staff.email }),
                        others.length > 0 && h('span', { class: 'field-hint', text: `Diğer görevleri: ${others.join(', ')}` })),
                    button);
            }

            async function choose(item) {
                let permissions;
                try { permissions = await managerTemplate(); } catch (error) { toast.error(error.userMessage); return; }
                const submit = h('button', { class: 'btn btn-primary', type: 'button', 'data-save': '', text: 'Yönetici olarak ata' });
                const general = h('div', { class: 'field-error', role: 'alert', hidden: true });
                submit.addEventListener('click', () => withBusy(submit, async () => {
                    general.hidden = true;
                    try {
                        close(await assignManager(item.staff.id, branch.id));
                    } catch (error) {
                        general.textContent = error.userMessage;
                        general.hidden = false;
                    }
                }));
                confirmBox.hidden = false;
                confirmBox.replaceChildren(
                    h('p', {}, h('strong', { text: item.staff.name }), ` kişisini ${branch.name} şubesine Şube yöneticisi olarak atıyorsunuz. Şube yöneticisi şablonundaki ${permissions.length} yetki verilir. Yetkileri sonra Personel sayfasından değiştirebilirsiniz.`),
                    general,
                    h('div', { class: 'form-actions' }, h('button', { class: 'btn', type: 'button', text: 'Başka kişi seç', on: { click: () => { confirmBox.hidden = true; } } }), submit));
                submit.focus();
            }

            let timer = 0;
            search.input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 300); });
            void load();
            return root;
        },
    });
}

export const branchStatusBadge = status => (status === 'active' ? badge('Aktif', 'ok') : badge('Pasif', 'neutral'));
