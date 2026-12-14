// Boş durum: neden boş olduğunu ve ilk adımı söyler.
//   emptyView({ title: 'Bu şubede henüz üye yok.', message: '...', action: { label: 'Yeni üye kaydet', href: '#/uyeler' } })
import { h } from './dom.js';

export function emptyView({ icon = '📭', title, message, action }) {
    return h('section', { class: 'state-view state-empty' },
        h('div', { class: 'state-icon', 'aria-hidden': 'true', text: icon }),
        h('h2', { text: title }),
        message && h('p', { text: message }),
        action && h('div', { class: 'state-actions' }, action.href
            ? h('a', { class: 'btn btn-primary', href: action.href, text: action.label })
            : h('button', { class: 'btn btn-primary', type: 'button', text: action.label, on: { click: action.onClick } })));
}
