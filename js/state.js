// Uygulama durumu: oturum, seçili şube, yetkiler, bağlantı ve kaydedilmemiş form kaydı.
// Erişim belirteci (token) YALNIZCA bellekte tutulur. localStorage / sessionStorage kullanılmaz.

const listeners = new Set();

export const state = {
    config: { configured: false, environment: 'local', url: '', key: '' },
    mock: false,
    token: null,            // yalnızca bellek
    session: null,          // gym_staff_context yanıtı (API-Sozlesmesi.md 6.1.1)
    branchId: null,         // seçili şube (allBranches true iken null)
    allBranches: false,     // owner "Tüm şubeler" görünümünde (W1.2). Sayfalar şube kimliği yerine bunu kontrol eder.
    online: navigator.onLine,
    sessionExpired: false,
    loginPath: '#/giris',   // oturum yokken yönlendirilecek rota (W1.2 giriş sayfasını bağlar)
};

/** Durum değişince çağrılır. Dönen fonksiyon aboneliği bitirir. */
export function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
function emit(reason) {
    for (const listener of [...listeners]) listener(reason, state);
}

/* ---------- Oturum ---------- */

export function setSession(context, token = state.token) {
    state.session = context;
    state.token = token;
    state.sessionExpired = false;
    const branches = context?.branches ?? [];
    if (state.allBranches && !(context?.is_owner && branches.length > 1)) state.allBranches = false;
    if (state.allBranches) state.branchId = null;
    else if (!branches.some(branch => branch.id === state.branchId)) state.branchId = defaultBranchId(context);
    emit('session');
}

function defaultBranchId(context) {
    const branches = context?.branches ?? [];
    const assigned = (context?.assignments ?? []).find(item => item.branch_id && branches.some(b => b.id === item.branch_id));
    return assigned?.branch_id ?? branches[0]?.id ?? null;
}

export function clearSession() {
    state.session = null;
    state.token = null;
    state.branchId = null;
    state.allBranches = false;
    dirty.clear();
    emit('session');
}

/** Şube seçer. null = "Tüm şubeler" (yalnızca owner, çok şubede). */
export function setBranch(branchId) {
    const all = branchId === null;
    if (state.branchId === branchId && state.allBranches === all) return;
    state.branchId = branchId;
    state.allBranches = all;
    emit('branch');
}
export const isAllBranches = () => state.allBranches;

export function setOnline(online) {
    if (state.online === online) return;
    state.online = online;
    emit('online');
}

export const isSignedIn = () => Boolean(state.session);
export const isOwner = () => Boolean(state.session?.is_owner);

/** Seçili şubedeki etkin yetki anahtarları. Owner'da 17 yetkinin tamamı açıktır. */
export function permissions(branchId = state.branchId) {
    const map = state.session?.permissions_by_branch ?? {};
    if (branchId && map[branchId]) return map[branchId];
    // Şube seçili değilse (veya owner'ın şubesi yoksa) görevlerdeki yetkilerin birleşimi.
    return [...new Set((state.session?.assignments ?? []).flatMap(item => item.permissions))];
}

/** Tek yetki var mı? Owner her zaman evet. */
export function can(key) {
    return isOwner() || permissions().includes(key);
}

/** Listeden en az biri var mı? Boş liste = herkes. */
export function canAny(keys = []) {
    return keys.length === 0 || isOwner() || keys.some(key => permissions().includes(key));
}

export function currentAssignment() {
    const items = state.session?.assignments ?? [];
    return items.find(item => item.branch_id === state.branchId) ?? items.find(item => item.title === 'owner') ?? items[0] ?? null;
}

const TITLE_LABELS = {
    owner: 'İşletme yöneticisi',
    branch_manager: 'Şube yöneticisi',
    receptionist: 'Resepsiyon',
    trainer: 'Antrenör',
    custom: 'Özel yetki',
};
export function titleLabel() {
    if (isOwner()) return TITLE_LABELS.owner;
    return TITLE_LABELS[currentAssignment()?.title] ?? '';
}

/* ---------- Kaydedilmemiş form kaydı ---------- */
// Bir form değişince markDirty(anahtar), kaydedilince veya vazgeçilince clearDirty(anahtar) çağrılır.
// Router rota değişiminde ve tarayıcı sekmeyi kapatırken buna bakar.

const dirty = new Set();
export const markDirty = key => { dirty.add(key); };
export const clearDirty = key => { dirty.delete(key); };
export const isDirty = () => dirty.size > 0;
export const clearAllDirty = () => dirty.clear();

window.addEventListener('beforeunload', event => {
    if (dirty.size) {
        event.preventDefault();
        event.returnValue = '';
    }
});
