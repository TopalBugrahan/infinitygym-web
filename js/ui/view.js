// Sayfa verisi yükleme akışı: iskelet -> (boş | içerik | hata + Tekrar dene). Sayfa görevleri bunu kullanır.
//   await loadView(kapsayici, () => api.rpc('gym_staff_list', {...}), {
//       isEmpty: veri => veri.items.length === 0,
//       empty: () => ({ title: 'Bu şubede henüz personel yok.', action: { label: 'Personel ekle', href: '#/personel' } }),
//       render: (veri, kapsayici) => { ... DOM ekle ... },
//   });
import { showLoading } from './skeleton.js';
import { emptyView } from './empty.js';
import { errorView } from './error.js';

const generations = new WeakMap();

export async function loadView(container, loader, { render, isEmpty, empty, loading } = {}) {
    const generation = (generations.get(container) ?? 0) + 1;
    generations.set(container, generation);
    const stop = showLoading(container, loading);
    try {
        const data = await loader();
        if (generations.get(container) !== generation) return undefined;  // daha yeni bir yükleme başladı
        stop();
        container.replaceChildren();
        if (isEmpty?.(data)) container.append(emptyView(empty(data)));
        else await render(data, container);
        return data;
    } catch (error) {
        if (generations.get(container) !== generation) return undefined;
        stop();
        container.replaceChildren(errorView(error, { onRetry: () => loadView(container, loader, { render, isEmpty, empty, loading }) }));
        return undefined;
    }
}
