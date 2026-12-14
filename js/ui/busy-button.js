// İşlem sürüyor: butonda dönen gösterge, tekrar basılamaz, aynı istek iki kez gönderilmez.
//   busyButton(buton, async () => { await api.rpc(...); toast.success('Kaydedildi.'); }, { save: true });
// save:true olan butonlar bağlantı yokken pasif olur (js/ui/offline.js).
import { h } from './dom.js';
import { state } from '../state.js';

export function busyButton(button, handler, { save = false } = {}) {
    if (save) {
        button.dataset.save = '';
        if (!state.online) disableForOffline(button);
    }
    button.addEventListener('click', event => withBusy(button, () => handler(event)));
    return button;
}

/** Form gönderiminde de kullanılabilir: withBusy(submitButton, async () => {...}). Sürerken ikinci çağrı yok sayılır. */
export async function withBusy(button, task) {
    if (button.getAttribute('aria-busy') === 'true') return undefined;
    const label = button.textContent;
    button.setAttribute('aria-busy', 'true');
    button.setAttribute('aria-disabled', 'true');
    const spinner = h('span', { class: 'spinner', 'aria-hidden': 'true' });
    button.prepend(spinner);
    try {
        return await task();
    } finally {
        spinner.remove();
        button.removeAttribute('aria-busy');
        button.removeAttribute('aria-disabled');
        if (button.textContent !== label) button.textContent = label;
    }
}

export function disableForOffline(button) {
    button.disabled = true;
    button.setAttribute('data-offline-disabled', '');
}
export function enableAfterOffline(button) {
    button.disabled = false;
    button.removeAttribute('data-offline-disabled');
}
