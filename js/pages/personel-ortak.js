// Personel sayfalarının ortak parçaları (W1.3): katalog, biçimleme, yetki seçici, form penceresi, şifre üretimi ve gösterimi.
// Kullanıcı verisi yalnızca textContent ile basılır (js/ui/dom.js h()).
import { api } from '../api/client.js';
import { state, isOwner } from '../state.js';
import { h, uid } from '../ui/dom.js';
import { toast } from '../ui/toast.js';
import { withBusy } from '../ui/busy-button.js';
import { field } from '../ui/form.js';
import { badge } from '../ui/badge.js';

/* ---------- Katalog (gym_permission_catalog) ---------- */

let catalogCache = { session: null, promise: null };
/** Oturum başına bir kez yüklenir. Hata olursa önbellek temizlenir (tekrar denenebilir). */
export function loadCatalog() {
    if (catalogCache.session !== state.session || !catalogCache.promise) {
        const promise = api.rpc('gym_permission_catalog');
        promise.catch(() => { if (catalogCache.promise === promise) catalogCache = { session: null, promise: null }; });
        catalogCache = { session: state.session, promise };
    }
    return catalogCache.promise;
}

export const groupsOf = catalog => [...catalog.groups].sort((a, b) => a.order - b.order);
export const permissionsOf = (catalog, groupKey) => catalog.permissions.filter(item => item.group === groupKey).sort((a, b) => a.order - b.order);
const permissionName = (catalog, key) => catalog.permissions.find(item => item.key === key)?.name ?? key;

const TITLE_FALLBACK = { owner: 'İşletme yöneticisi', branch_manager: 'Şube yöneticisi', receptionist: 'Resepsiyon', trainer: 'Antrenör', custom: 'Özel' };
export function titleName(title, catalog) {
    return catalog?.templates.find(item => item.title === title)?.label ?? TITLE_FALLBACK[title] ?? title;
}

/** Görevdeki açık yetkilerin gruplarının ikonları: [{ icon, name }] */
export function openGroups(permissions, catalog) {
    return groupsOf(catalog).filter(group => permissionsOf(catalog, group.key).some(item => permissions.includes(item.key)));
}

/* ---------- Yetkiler ve şubeler (oturumdan) ---------- */

const callerPermissions = branchId => (isOwner() ? state.session.permissions_by_branch[branchId] ?? [] : state.session.permissions_by_branch?.[branchId] ?? []);
export const canManageBranch = branchId => isOwner() || callerPermissions(branchId).includes('staff.manage');
export const hasPermissionAnywhere = key => isOwner() || Object.values(state.session?.permissions_by_branch ?? {}).some(list => list.includes(key));
/** Çağıranın görev ekleyebileceği (aktif) şubeler. */
export const manageableBranches = () => (state.session?.branches ?? []).filter(branch => branch.status !== 'inactive' && canManageBranch(branch.id));
/** Seçilen şubelerin hepsinde çağıranda bulunan yetkiler (vermesine izin verilenler). */
export function grantableKeys(branchIds, catalog) {
    if (isOwner()) return new Set(catalog.owner_fixed);
    const lists = (branchIds.length ? branchIds : []).map(id => callerPermissions(id));
    if (!lists.length) return new Set(catalog.owner_fixed);
    return new Set(lists.reduce((acc, list) => acc.filter(key => list.includes(key))));
}
/** Owner olmayan çağıran owner veya Şube yöneticisi görevini düzenleyemez. */
export const isProtectedAssignment = item => !isOwner() && ['owner', 'branch_manager'].includes(item.title);

/* ---------- Biçimleme ---------- */

export const fmtDate = value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
    return match ? `${match[3]}.${match[2]}.${match[1]}` : '·';
};
export const fmtDateTime = iso => {
    if (!iso) return '·';
    try { return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(new Date(iso)); } catch { return iso; }
};
export const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const countLabel = (count, catalog) => `${count} / ${catalog.total}`;

/* ---------- Hata gösterimi ---------- */

/** Formun üstündeki genel hata satırı (role=alert). */
export function errorSlot() {
    const el = h('div', { class: 'form-summary', role: 'alert', hidden: true });
    return {
        el,
        show(message) { el.textContent = message; el.hidden = !message; if (message) el.scrollIntoView?.({ block: 'nearest' }); },
        clear() { el.textContent = ''; el.hidden = true; },
    };
}

/* ---------- İstek kimliği ---------- */

/** Aynı niyetin (aynı içerik) tekrarı aynı request_id'yi kullanır; içerik değişince yenisi üretilir (API-Sozlesmesi.md 1.2). */
export function requestIds() {
    let last = { signature: null, id: null };
    return {
        for(body) {
            const signature = JSON.stringify(body);
            if (last.signature !== signature) last = { signature, id: api.newRequestId() };
            return last.id;
        },
        renew() { last = { signature: null, id: null }; },
    };
}

/* ---------- Geçici şifre ---------- */

const SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '-_!@#$%'];
/** 14 karakter: büyük, küçük, rakam ve işaret içerir (Auth şifre ilkesi: en az 10). */
export function generatePassword(length = 14) {
    const pick = set => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
    const chars = SETS.map(pick);
    const all = SETS.join('');
    while (chars.length < length) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i -= 1) {   // Fisher-Yates
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
}

export async function copyText(text, input) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success('Şifre kopyalandı.');
    } catch {
        if (input) { input.focus(); input.select(); }
        toast.warn('Panoya kopyalanamadı. Şifreyi seçip elle kopyalayın.');
    }
}

/** Geçici şifre alanı: otomatik öneri + Yenile + Kopyala. */
export function passwordField() {
    const control = field({ label: 'Geçici şifre', name: 'temp_password', required: true, value: generatePassword(), autocomplete: 'off', maxlength: 72, hint: 'En az 10 karakter. Panel güçlü bir şifre önerir; isterseniz değiştirebilirsiniz.' });
    control.input.setAttribute('spellcheck', 'false');
    const regen = h('button', { class: 'btn btn-sm', type: 'button', text: 'Yeni öner', on: { click: () => { control.input.value = generatePassword(); control.clearError(); control.input.dispatchEvent(new Event('input', { bubbles: true })); } } });
    const copy = h('button', { class: 'btn btn-sm', type: 'button', text: 'Kopyala', on: { click: () => copyText(control.input.value, control.input) } });
    control.el.append(h('div', { class: 'demo-row' }, regen, copy));
    return control;
}

/** Şifrenin YALNIZCA bir kez gösterildiği pencere. Kapanınca DOM'dan silinir, başka yerde saklanmaz. */
export function showPasswordOnce({ title, staffName, password, expiresAt }) {
    return new Promise(resolve => {
        const input = h('input', { class: 'secret-input', type: 'text', value: password, readonly: true, 'aria-label': 'Geçici şifre', spellcheck: 'false' });
        const dialog = h('dialog', { class: 'dialog dialog-form', 'aria-label': title });
        const close = h('button', { class: 'btn btn-primary', type: 'button', text: 'Şifreyi ilettim, kapat', on: { click: () => dialog.close() } });
        dialog.append(
            h('div', { class: 'dialog-body' },
                h('h2', { text: title }),
                h('p', { class: 'inline-note', role: 'alert', text: 'Bu şifreyi personele iletin. Şifre bir daha gösterilmeyecek.' }),
                h('p', { text: `${staffName} ilk girişte yeni bir şifre belirleyecek.` }),
                h('div', { class: 'secret-row' }, input, h('button', { class: 'btn', type: 'button', text: 'Kopyala', on: { click: () => copyText(password, input) } })),
                expiresAt && h('p', { class: 'field-hint', text: `Şifre ${fmtDateTime(expiresAt)} tarihine kadar geçerlidir.` })),
            h('div', { class: 'dialog-actions' }, close));
        dialog.addEventListener('cancel', event => event.preventDefault());   // yanlışlıkla Esc ile kapanmasın
        dialog.addEventListener('close', () => { input.value = ''; dialog.remove(); resolve(); });
        document.body.append(dialog);
        dialog.showModal();
        input.select();
    });
}

/* ---------- Form penceresi ---------- */

/**
 * Formlu pencere. onSubmit({ setError }) başarıda dönerse pencere kapanır (true); false dönerse açık kalır;
 * ApiError fırlatırsa sade Türkçe mesajı pencerede gösterilir. Kapanınca Promise true (gönderildi) / false (vazgeçildi).
 */
export function formDialog({ title, intro, content, submitLabel, onSubmit }) {
    return new Promise(resolve => {
        const heading = h('h2', { id: uid('dlg'), text: title });
        const slot = errorSlot();
        const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: submitLabel });
        const cancel = h('button', { class: 'btn', type: 'button', text: 'Vazgeç' });
        const form = h('form', { novalidate: true }, h('div', { class: 'dialog-body' }, heading, intro && h('p', { class: 'field-hint', text: intro }), content, slot.el),
            h('div', { class: 'dialog-actions' }, cancel, submit));
        const dialog = h('dialog', { class: 'dialog dialog-form', 'aria-labelledby': heading.id }, form);
        let result = false;
        cancel.addEventListener('click', () => dialog.close());
        form.addEventListener('submit', event => {
            event.preventDefault();
            withBusy(submit, async () => {
                slot.clear();
                try {
                    const outcome = await onSubmit({ setError: slot.show });
                    if (outcome !== false) { result = true; dialog.close(); }
                } catch (error) {
                    slot.show(error?.userMessage ?? 'Bir sorun oluştu. Biraz sonra tekrar deneyin.');
                }
            });
        });
        dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
        document.body.append(dialog);
        dialog.showModal();
    });
}

/* ---------- Unvan + yetki seçici ---------- */

/**
 * Unvan seçimi ve 17 yetkilik kutu listesi.
 *  - Unvan seçilince kutular şablona göre işaretlenir (GB 2.3). "Özel" boş başlar.
 *  - Owner olmayan çağıran (personel yönetimi yetkisi): yalnızca Resepsiyon / Antrenör seçilir, kutular kilitlidir
 *    ve kendisinde olmayan yetkiyi içeren unvan seçilemez (cannot_grant). Sunucu yine de doğrular.
 * options: { catalog, getBranchIds: () => string[], getName: () => string, includeOwner?: boolean, initialTitle? }
 */
export function titlePermissionPicker({ catalog, getBranchIds, getName, includeOwner = false, initialTitle = '' }) {
    const restricted = !isOwner();
    const titleOptions = catalog.templates.filter(item => !restricted || ['receptionist', 'trainer'].includes(item.title));
    if (includeOwner && !restricted) titleOptions.push({ title: 'owner', label: 'İşletme yöneticisi (tüm işletme)', permissions: catalog.owner_fixed });
    const title = field({
        label: 'Unvan', name: 'title', required: true, value: '',
        options: [{ value: '', label: 'Unvan seçin' }, ...titleOptions.map(item => ({ value: item.title, label: item.label }))],
        hint: restricted ? 'Personel yönetimi yetkinizle yalnızca Resepsiyon veya Antrenör unvanı verebilirsiniz. Yetkileri değiştiremezsiniz.' : 'Unvan seçince yetki kutuları o unvanın şablonuna göre işaretlenir. Sonra değiştirebilirsiniz.',
    });
    const boxes = new Map();
    const hintsBox = h('div', { class: 'perm-hints', 'aria-live': 'polite' });
    const counter = h('p', { class: 'perm-counter', 'aria-live': 'polite' });
    const fixedNote = h('p', { class: 'inline-note info', text: 'Bu unvan tüm işletmede 17 yetkinin tamamına sahiptir. Yetki seçilmez.', hidden: true });
    const list = h('div', { class: 'perm-picker' });
    for (const group of groupsOf(catalog)) {
        list.append(h('fieldset', { class: 'perm-group' },
            h('legend', { text: `${group.icon} ${group.name}` }),
            permissionsOf(catalog, group.key).map(item => {
                const id = uid('perm');
                const box = h('input', { type: 'checkbox', id, name: 'permission', value: item.key });
                box.addEventListener('change', refreshHints);
                boxes.set(item.key, box);
                return h('div', { class: 'perm-item' }, box, h('label', { for: id }, h('span', { class: 'perm-name', text: item.name }), item.sensitive && badge('Hassas', 'warn'), h('span', { class: 'field-hint', text: item.what })));
            })));
    }

    const selectedTitle = () => title.input.value;
    const checked = () => [...boxes].filter(([, box]) => box.checked).map(([key]) => key);

    function refreshHints() {
        const on = new Set(checked());
        const name = getName()?.trim() || 'Bu kişi';
        counter.textContent = `${on.size} / ${catalog.total} yetki seçili`;
        hintsBox.replaceChildren(...catalog.hints
            .filter(hint => hint.when_on_any.some(key => on.has(key)) && hint.when_off_all.every(key => !on.has(key)))
            .map(hint => h('p', { class: 'inline-note info', text: hint.message.replaceAll('{name}', name) })));
    }

    /** Şube seçimi değişince: kendinde olmayan yetkiyi içeren unvanları pasifleştirir, kutuları günceller. */
    function refresh() {
        const grantable = grantableKeys(getBranchIds(), catalog);
        for (const option of title.input.options) {
            const template = titleOptions.find(item => item.title === option.value);
            const blocked = restricted && template && template.permissions.some(key => !grantable.has(key));
            option.disabled = Boolean(blocked);
            option.textContent = blocked ? `${template.label} (kendinizde olmayan yetki var)` : (template?.label ?? option.textContent);
        }
        if (title.input.selectedOptions[0]?.disabled) { title.input.value = ''; applyTemplate(''); }
        for (const [key, box] of boxes) {
            const allowed = grantable.has(key);
            box.disabled = restricted || !allowed || selectedTitle() === 'owner';
            if (!allowed) box.checked = false;
        }
        refreshHints();
    }

    function applyTemplate(value) {
        const template = titleOptions.find(item => item.title === value);
        const isOwnerTitle = value === 'owner';
        fixedNote.hidden = !isOwnerTitle;
        list.hidden = isOwnerTitle;
        for (const [key, box] of boxes) box.checked = !isOwnerTitle && Boolean(template?.permissions.includes(key));
        refresh();
    }

    title.input.addEventListener('change', () => applyTemplate(selectedTitle()));
    if (initialTitle && titleOptions.some(item => item.title === initialTitle)) { title.input.value = initialTitle; applyTemplate(initialTitle); } else refresh();

    return {
        el: h('div', { class: 'perm-block' }, title.el, fixedNote, counter, hintsBox, list),
        title,
        refresh,
        value: () => ({ title: selectedTitle(), permissions: selectedTitle() === 'owner' ? [] : checked() }),
        /** Şablonda olmadığı hâlde elle açılan hassas yetkiler (onay penceresinde uyarı için). */
        manuallyOpenedSensitive() {
            const template = titleOptions.find(item => item.title === selectedTitle());
            return checked().filter(key => !template?.permissions.includes(key) && catalog.permissions.find(item => item.key === key)?.sensitive);
        },
        refreshHints,
    };
}

/** Onay penceresi için hassas yetki uyarı metni (katalogdaki `confirm`, yoksa yedek metin; API-Sozlesmesi.md 3.4). */
export function sensitiveConfirmText(keys, catalog, name) {
    return keys.map(key => {
        const item = catalog.permissions.find(entry => entry.key === key);
        return (item?.confirm ?? `{name} için '${item?.name ?? key}' yetkisi açılacak. Devam edilsin mi?`).replaceAll('{name}', name);
    }).join(' ');
}

export { permissionName };
