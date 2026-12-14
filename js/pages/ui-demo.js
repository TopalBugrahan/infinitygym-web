// #/ui-demo (yalnızca ?mock=1): tüm ortak bileşenler ve ekran durumları. Yeni bileşen eklenince buraya da eklenir.
import { api } from '../api/client.js';
import { state, permissions, titleLabel, isOwner } from '../state.js';
import { h } from '../ui/dom.js';
import { toast } from '../ui/toast.js';
import { confirmDialog, alertDialog } from '../ui/dialog.js';
import { skeleton, showLoading } from '../ui/skeleton.js';
import { emptyView } from '../ui/empty.js';
import { errorView, forbiddenView, sessionEndedView, conflictView, conflictNote } from '../ui/error.js';
import { badge, statusBadge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';
import { field, applyFieldErrors, trackDirty } from '../ui/form.js';
import { busyButton } from '../ui/busy-button.js';
import { simulateOffline } from '../ui/offline.js';
import { showNewVersion } from '../version.js';
import { loadView } from '../ui/view.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const button = (text, onClick, variant = '') => h('button', { class: `btn ${variant}`.trim(), type: 'button', text, on: { click: onClick } });
const section = (title, ...children) => h('section', { class: 'demo-section' }, h('h2', { text: title }), ...children);

export default function render({ container }) {
    const cleanups = [];

    /* Toast */
    const toasts = section('Bildirim (toast)', h('div', { class: 'demo-row' },
        button('Başarı', () => toast.success('Üye kaydedildi.'), 'btn-primary'),
        button('Bilgi', () => toast.info('Yetkileriniz güncellendi.')),
        button('Uyarı', () => toast.warn('Bu sayfaya erişiminiz yok')),
        button('Hata', () => toast.error('Kayıt yapılamadı. Tekrar deneyin.')),
        button('Kalıcı + eylem', () => toast.show({ message: 'Panelin yeni sürümü hazır.', duration: 0, action: { label: 'Yenile', onClick: () => toast.success('Yenilenirdi.') } }))));

    /* Pencere */
    const dialogs = section('Pencere ve onay', h('div', { class: 'demo-row' },
        button('Onay penceresi', async () => {
            const ok = await confirmDialog({ title: 'Üyelik iptal edilsin mi?', message: 'İptal edilen üye salona giremez. Devam edilsin mi?', confirmLabel: 'İptal et', danger: true });
            toast.info(ok ? 'Onaylandı.' : 'Vazgeçildi.');
        }),
        button('Bilgi penceresi', () => alertDialog({ title: 'Bilgi', message: 'Bu bir bilgi penceresidir.' }))));

    /* İşlem sürüyor */
    const busy = h('button', { class: 'btn btn-primary', type: 'button', text: 'Kaydet (2 sn sürer)' });
    let calls = 0;
    busyButton(busy, async () => {
        calls += 1;
        await sleep(2000);
        toast.success(`Kaydedildi. (gönderilen istek: ${calls})`);
    }, { save: true });
    const busySection = section('İşlem sürüyor butonu', h('p', { class: 'field-hint', text: 'Sürerken tekrar basılamaz; istek bir kez gider. Bağlantı yokken pasif olur.' }), busy);

    /* Yükleniyor */
    const slowBox = h('div', { class: 'card' });
    const loading = section('Yükleniyor (iskelet)',
        h('div', { class: 'demo-grid' }, h('div', { class: 'card' }, skeleton({ lines: 3, blocks: 1 })), slowBox),
        h('p', { class: 'field-hint', text: 'Sağdaki kutuda "hâlâ yükleniyor" notu demo için 3 saniyede çıkar (gerçekte 10 saniye).' }));
    const stopSlow = showLoading(slowBox, { lines: 3, slowAfterMs: 3000 });
    cleanups.push(stopSlow);

    /* Boş / hata / 403 / 401 / 409 / bağlantı yok */
    const states = section('Ekran durumları', h('div', { class: 'demo-grid' },
        emptyView({ title: 'Bu şubede henüz üye yok.', message: 'İlk üyeyi kaydederek başlayın.', action: { label: 'Yeni üye kaydet', onClick: () => toast.info('Üye kaydı 2. aşamada.') } }),
        errorView(Object.assign(new Error('x'), { kind: 'server', code: 'internal_error', details: 'sahte sunucu hatası', status: 500 }), { onRetry: () => toast.info('Tekrar denendi.') }),
        errorView(Object.assign(new Error('x'), { kind: 'network', code: 'network_error', details: 'Failed to fetch' }), { onRetry: () => toast.info('Tekrar denendi.') }),
        forbiddenView(),
        sessionEndedView(),
        conflictView({ onReload: () => toast.info('Güncel veri yüklendi.') })));

    /* Gerçek istemci hata eşlemesi (sahte uçlar) */
    const result = h('div', { class: 'card', 'aria-live': 'polite' }, h('p', { class: 'field-hint', text: 'Bir hata seçin: istemci HTTP yanıtını sınıflandırır.' }));
    const mapping = section('İstemci hata eşlemesi (sahte API)', h('div', { class: 'demo-row' },
        ...[
            ['401 (oturumu bitirir)', 'mock_error_401'], ['403 session_inactive (oturumu bitirir)', 'mock_error_session_inactive'], ['403 permission_denied', 'mock_error_403'],
            ['409', 'mock_error_409'], ['422', 'mock_error_422'], ['Ağ hatası', 'mock_error_network'], ['500', 'mock_error_500'],
        ].map(([label, name]) => button(label, async () => {
            try {
                await api.rpc(name);
            } catch (error) {
                result.replaceChildren(
                    h('p', {}, h('strong', { text: `${label} → ` }), badge(error.kind, 'info'), ' ', error.userMessage),
                    Object.keys(error.fields).length ? h('p', { text: `Alan hataları: ${JSON.stringify(error.fields)}` }) : null,
                    errorView(error, { onRetry: () => toast.info('Tekrar denendi.') }));
                // Oturum hataları (401, session_inactive) gerçekten oturumu bitirir: giriş ekranına dönülür.
            }
        }))), result);

    /* Bağlantı yok */
    const offline = section('Bağlantı yok şeridi', h('div', { class: 'demo-row' },
        button('Bağlantı yokmuş gibi yap', () => simulateOffline(true)),
        button('Bağlantıyı geri getir', () => simulateOffline(false))),
        h('p', { class: 'field-hint', text: 'Gerçek online/offline olayları da şeridi açar. Çevrimdışıyken kaydet butonları pasif olur.' }));
    cleanups.push(() => simulateOffline(false));

    /* Form */
    const name = field({ label: 'Ad soyad', name: 'name', required: true, hint: 'Yazınca form "kaydedilmemiş" sayılır; başka sayfaya geçerken uyarılırsınız.' });
    const email = field({ label: 'E-posta', name: 'email', type: 'email' });
    const summary = h('p', { class: 'form-summary', hidden: true });
    const form = h('form', { novalidate: true }, name.el, email.el, summary);
    const track = trackDirty(form, 'ui-demo-form');
    const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Kaydet (422 dener)' });
    busyButton(submit, async event => {
        event.preventDefault();
        summary.hidden = true;
        try {
            await api.rpc('mock_error_422');
        } catch (error) {
            const rest = applyFieldErrors(error, { name, email });
            summary.hidden = rest.length === 0;
            summary.textContent = rest.join(' · ');
            toast.error(error.userMessage);
        }
    }, { save: true });
    form.addEventListener('submit', event => event.preventDefault());
    const clear = button('Değişikliği temizle', () => track.clear());
    form.append(h('div', { class: 'form-actions' }, submit, clear),
        conflictNote());
    const forms = section('Form, alan hataları ve kaydedilmemiş değişiklik', h('div', { class: 'card' }, form));
    cleanups.push(() => track.clear());

    /* Rozet ve tablo */
    const staff = [
        { name: 'Ahmet Yılmaz', email: 'ahmet@example.com', status: 'active' },
        { name: 'Mehmet Kaya', email: 'mehmet@example.com', status: 'must_change_password' },
        { name: 'Ayşe Demir', email: 'ayse@example.com', status: 'disabled' },
    ];
    const tables = section('Rozet ve tablo',
        h('div', { class: 'demo-row' }, badge('Nötr'), badge('Vurgu', 'accent'), badge('Başarılı', 'ok'), badge('Uyarı', 'warn'), badge('Hata', 'danger'), badge('Bilgi', 'info')),
        dataTable({ caption: 'Personel', columns: [{ key: 'name', label: 'Ad' }, { key: 'email', label: 'E-posta' }, { label: 'Durum', render: row => statusBadge(row.status) }], rows: staff }));

    /* loadView */
    const viewBox = h('div', { class: 'card' });
    let fail = true;
    const views = section('Veri yükleme akışı (loadView)', h('div', { class: 'demo-row' },
        button('Başarılı yükle', () => run(false)), button('Boş liste', () => run(false, true)), button('Hata + Tekrar dene', () => { fail = true; run(true); })), viewBox);
    function run(shouldFail, empty = false) {
        void loadView(viewBox, async () => {
            await sleep(700);
            if (shouldFail && fail) { fail = false; throw await api.rpc('mock_error_500').catch(error => error); }
            return { items: empty ? [] : staff };
        }, {
            isEmpty: data => data.items.length === 0,
            empty: () => ({ title: 'Bu şubede henüz personel yok.', message: 'İlk kişiyi ekleyerek başlayın.' }),
            render: (data, box) => box.append(dataTable({ caption: 'Personel', columns: [{ key: 'name', label: 'Ad' }], rows: data.items })),
        });
    }

    /* Yeni sürüm */
    const version = section('Yeni sürüm uyarısı', button('Yeni sürüm bildirimini göster', () => showNewVersion()),
        h('p', { class: 'field-hint', text: 'Gerçekte version.json 5 dakikada bir ve sekme odağa gelince okunur.' }));

    /* Oturum bilgisi */
    const info = section('Şu anki profil',
        h('p', {}, h('strong', { text: state.session.user.name }), ' · ', badge(titleLabel(), 'accent'), isOwner() ? ' · 17 yetkinin tamamı' : ` · ${permissions().length} yetki`),
        h('div', { class: 'perm-list' }, permissions().map(key => badge(key))),
        h('p', { class: 'field-hint', text: 'Üst bardaki "Sahte profil" listesinden Buğra, Ahmet ve Mehmet arasında geçin; sol menü ve şube seçimi yetkiye göre değişir.' }));

    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'Bileşen demosu' }), badge('Sahte veri', 'warn')),
        info, toasts, dialogs, busySection, loading, states, mapping, offline, forms, tables, views, version);
    return () => cleanups.forEach(fn => fn());
}
