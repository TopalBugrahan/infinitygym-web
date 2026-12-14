// "Yetkilerim" bağlantı noktası. js/pages/hesabim.js (W1.6) Hesabım sayfasında bu işlevi çağırır.
//
//   renderYetkilerim(container, { session })
//     container  Hesabım sayfasındaki "Yetkilerim" bölümünün gövdesi (boş bir <div>)
//     session    state.session (gym_staff_context yanıtı)
//     döner      isteğe bağlı temizlik fonksiyonu
//
// >>> W1.4: bu dosyanın gövdesini (kart açıklamalı Yetkilerim görünümüyle) değiştirin; imza aynı kalırsa Hesabım sayfasına dokunmak gerekmez.
// Buradaki sürüm yalnızca yer tutucudur: her şube için unvan ve yetki adları, salt okunur.
import { api } from '../api/client.js';
import { h } from './dom.js';
import { badge } from './badge.js';
import { loadView } from './view.js';

const TITLES = { owner: 'İşletme yöneticisi', branch_manager: 'Şube yöneticisi', receptionist: 'Resepsiyon', trainer: 'Antrenör', custom: 'Özel yetki' };

export function renderYetkilerim(container, { session }) {
    let alive = true;
    void loadView(container, () => api.rpc('gym_permission_catalog'), {
        loading: { lines: 3 },
        isEmpty: () => (session.assignments ?? []).length === 0,
        empty: () => ({ icon: '🔒', title: 'Aktif göreviniz yok.', message: 'Yetkileriniz görev aldığınızda burada listelenir.' }),
        render: (catalog, el) => {
            if (!alive) return;
            const names = Object.fromEntries((catalog?.permissions ?? []).map(item => [item.key, item.name]));
            el.append(...session.assignments.map(item => h('div', { class: 'yetki-blok' },
                h('h3', { text: `${item.branch_name ?? 'Tüm işletme'} · ${TITLES[item.title] ?? item.title}` }),
                item.title === 'owner'
                    ? h('p', { text: '17 yetkinin tamamına sahipsiniz.' })
                    : item.permissions.length
                        ? h('div', { class: 'perm-list' }, item.permissions.map(key => badge(names[key] ?? key)))
                        : h('p', { class: 'field-hint', text: 'Bu şubede açık bir yetkiniz yok.' }))));
        },
    });
    return () => { alive = false; };
}
