// Tablo. Hücre içeriği her zaman textContent veya verilen DOM düğümüdür.
//   dataTable({ caption: 'Personel', columns: [{ key: 'name', label: 'Ad' }, { label: 'Durum', render: s => statusBadge(s.status) }], rows })
// Satır yoksa emptyView göstermek çağıranın işidir (js/ui/view.js loadView bunu yapar).
import { h } from './dom.js';

export function dataTable({ caption, columns, rows, rowKey }) {
    const head = h('tr', {}, columns.map(column => h('th', { scope: 'col', class: column.align === 'end' ? 'num' : null, text: column.label })));
    const body = rows.map((row, index) => h('tr', { dataset: rowKey ? { key: String(row[rowKey]) } : undefined },
        columns.map(column => {
            const value = column.render ? column.render(row, index) : row[column.key];
            return h('td', { class: column.align === 'end' ? 'num' : null }, value ?? '');
        })));
    return h('div', { class: 'table-wrap', role: 'region', 'aria-label': caption, tabindex: '0' },
        h('table', { class: 'table' }, caption && h('caption', { class: 'visually-hidden', text: caption }), h('thead', {}, head), h('tbody', {}, body)));
}
