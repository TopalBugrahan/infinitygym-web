// Bağlantı yok şeridi (online/offline olaylarıyla) ve kaydet butonlarını pasifleştirme.
// Panel çevrimdışı kayıt yapmaz. Pasifleşecek butonlar data-save özniteliği taşır (busyButton(..., { save: true })).
import { state, setOnline } from '../state.js';
import { disableForOffline, enableAfterOffline } from './busy-button.js';

function apply() {
    const banner = document.getElementById('offline-banner');
    banner.hidden = state.online;
    for (const button of document.querySelectorAll('button[data-save]')) {
        if (state.online) {
            if (button.hasAttribute('data-offline-disabled')) enableAfterOffline(button);
        } else if (!button.disabled) {
            disableForOffline(button);
        }
    }
}

let simulated = false;
let update = () => {};

/** ui-demo için: bağlantı yokmuş gibi davran (gerçek online/offline olayları yine çalışır). */
export function simulateOffline(value) {
    simulated = value;
    update();
}

export function initOffline() {
    update = () => { setOnline(navigator.onLine && !simulated); apply(); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    // Çevrimdışıyken sonradan eklenen kaydet butonları da pasif olsun.
    new MutationObserver(() => { if (!state.online) apply(); }).observe(document.body, { childList: true, subtree: true });
    update();
}
