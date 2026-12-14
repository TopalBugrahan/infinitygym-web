// Şube seçici (üst bar). Tek şubede gizlidir, owner'da çok şubede "Tüm şubeler" seçeneği vardır.
// Son seçilen şubenin YALNIZCA kimliği localStorage'a yazılır (kişisel veri değildir). Erişilemezse sorunsuz devam edilir.
// "Tüm şubeler" = state.allBranches true ve state.branchId null (js/state.js).
import { state, setBranch } from '../state.js';
import { confirmLeave } from '../router.js';
import { h } from './dom.js';

const STORAGE_KEY = 'ig.lastBranch';
const ALL = 'all';

function readStored() {
    try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
function writeStored(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch { /* depolama yok: sorun değil */ }
}

/** Select'i oturumdaki şubelerle doldurur ve görünürlüğünü ayarlar. */
export function renderBranchSwitcher(select) {
    const session = state.session;
    const branches = session?.branches ?? [];
    const multi = branches.length > 1;
    const options = branches.map(branch => h('option', { value: branch.id, text: branch.name }));
    if (multi && session.is_owner) options.unshift(h('option', { value: ALL, text: 'Tüm şubeler' }));
    select.replaceChildren(...options);
    select.value = state.allBranches ? ALL : (state.branchId ?? '');
    select.disabled = false;
    select.hidden = !multi;
}

/** Girişten hemen önce (setSession'dan önce) çağrılır: son seçilen şube bu kişiye uygunsa onu ön seçer. */
export function applyStoredBranch(context) {
    const stored = readStored();
    const branches = context?.branches ?? [];
    if (stored === ALL && context?.is_owner && branches.length > 1) {
        state.allBranches = true;
        state.branchId = null;
    } else if (stored && branches.some(branch => branch.id === stored)) {
        state.allBranches = false;
        state.branchId = stored;
    }
}

/**
 * Üst bardaki select değişince çağrılır. Kaydedilmemiş form varsa sorar; vazgeçilirse false döner (select eski değere döner).
 * Şube değişince js/app.js sayfayı yeniden çizer; önceki şubenin verisi sayfa yeniden yüklendiği için kalmaz.
 */
export async function changeBranch(value) {
    if (value === (state.allBranches ? ALL : state.branchId)) return true;
    if (!(await confirmLeave())) return false;
    const all = value === ALL && state.session?.is_owner;
    if (all) {
        setBranch(null);
        writeStored(ALL);
    } else if ((state.session?.branches ?? []).some(branch => branch.id === value)) {
        setBranch(value);
        writeStored(value);
    }
    return true;
}
