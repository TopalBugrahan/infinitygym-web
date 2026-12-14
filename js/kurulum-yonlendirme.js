// Kurulum yönlendirmesi (W1.5). js/router.js dashboard'a girmeden önce çağırır:
//   owner ve gym_setup_state.completed === false ise '#/kurulum' döner (tam ekran sihirbaz), aksi hâlde null.
// Son okunan kurulum durumu state.setup içinde tutulur: { data, at }. Dashboard'daki "Kurulumu tamamla" kartı (W1.6)
//   const kurulum = await loadSetupState();   // her çağrıda taze okur; hata fırlatabilir
// ile aynı veriyi alır. Okunamazsa (ağ hatası vb.) yönlendirme yapılmaz, dashboard açılır.
import { api } from './api/client.js';
import { state, isOwner } from './state.js';

export const SETUP_PATH = '#/kurulum';
const DASHBOARD_PATH = '#/dashboard';

/** gym_setup_state yanıtını (API-Sozlesmesi.md 6.3.4) okur ve state.setup'a yazar. */
export async function loadSetupState() {
    const data = await api.rpc('gym_setup_state');
    state.setup = { data, at: Date.now() };
    return data;
}

/** Dashboard'a girilirken: kurulum bitmediyse sihirbaz rotasını döner. */
export async function setupRedirect(route) {
    if (route.path !== DASHBOARD_PATH || !isOwner()) return null;
    try {
        const data = await loadSetupState();
        return data.completed ? null : SETUP_PATH;
    } catch {
        return null;
    }
}
