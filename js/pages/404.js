// Sayfa bulunamadı. Tanımsız hash rotaları buraya düşer.
import { emptyView } from '../ui/empty.js';

export default function render({ container }) {
    container.append(emptyView({
        icon: '🧭',
        title: 'Bu sayfa bulunamadı',
        message: 'Aradığınız sayfa yok ya da taşınmış olabilir.',
        action: { label: 'Ana sayfaya dön', href: '#/dashboard' },
    }));
}
