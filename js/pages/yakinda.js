// Henüz yazılmamış sayfaların yer tutucusu. Sayfa görevi kendi modülünü yazınca js/routes.js'te load değerini değiştirir.
import { emptyView } from '../ui/empty.js';
import { h } from '../ui/dom.js';

export default function render({ container, route }) {
    container.append(
        h('div', { class: 'page-head' }, h('h1', { text: route.title })),
        emptyView({
            icon: '🛠️',
            title: 'Bu sayfa henüz hazır değil',
            message: route.stage ? `Bu sayfa ${route.stage}. aşamada eklenecek.` : 'Bu sayfa yakında eklenecek.',
            action: { label: 'Ana sayfaya dön', href: '#/dashboard' },
        }),
    );
}
