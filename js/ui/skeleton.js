// Yükleniyor: içerik yerinde iskelet kutular. 10 saniyeyi geçerse "Hâlâ yükleniyor..." notu eklenir.
//   const bitir = showLoading(kapsayici);  ...veri gelince bitir();  (ya da kapsayıcının içeriğini değiştirmek yeterli)
import { h } from './dom.js';

export function skeleton({ lines = 4, blocks = 0 } = {}) {
    const root = h('div', { class: 'skeleton', 'aria-hidden': 'true' });
    for (let i = 0; i < blocks; i += 1) root.append(h('div', { class: 'skeleton-block' }));
    for (let i = 0; i < lines; i += 1) root.append(h('div', { class: 'skeleton-line' }));
    return root;
}

export const SLOW_MESSAGE = 'Hâlâ yükleniyor, bağlantınızı kontrol edin';

export function showLoading(container, { lines = 4, blocks = 0, slowAfterMs = 10000 } = {}) {
    container.setAttribute('aria-busy', 'true');
    const wrapper = h('div', { role: 'status' }, h('span', { class: 'visually-hidden', text: 'Yükleniyor' }), skeleton({ lines, blocks }));
    container.replaceChildren(wrapper);
    const timer = setTimeout(() => {
        wrapper.append(h('p', { class: 'skeleton-note', text: SLOW_MESSAGE }));
    }, slowAfterMs);
    return () => {
        clearTimeout(timer);
        container.removeAttribute('aria-busy');
    };
}
