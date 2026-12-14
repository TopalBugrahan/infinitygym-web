// ROTA TABLOSU. Sonraki görevler yalnızca js/pages/<sayfa>.js yazar ve BURADAKİ ilgili satırı günceller / yeni satır ekler.
//
// Bir rota şu alanlardan oluşur:
//   path         '#/personel' veya parametreli '#/uyeler/:id'  (parametreler ctx.params'ta, ?a=b sorgusu ctx.query'de)
//   title        Sekme başlığı ve sayfa adı ("<title> · Infinity Gym")
//   permissions  Yetki anahtarları (API-Sozlesmesi.md bölüm 3.1). Kişide EN AZ BİRİ varsa girer. [] = giriş yapan herkes.
//                Owner'da 17 yetkinin tamamı açıktır, bu yüzden owner her yetki listesinden geçer.
//   ownerOnly    true ise yalnızca owner girer (Şubeler, Ayarlar).
//   menu         { label, icon } varsa sol menüde görünür (yalnızca yetkisi olana). Sıra bu dizideki sıradır.
//   load         () => import('./pages/<sayfa>.js')  Sayfa modülü `export default function render(ctx)` verir.
//   stage        (isteğe bağlı) yer tutucu sayfalarda "hangi aşamada gelecek" notu için.
//   public/bare/mockOnly  (isteğe bağlı) oturumsuz açılır / menü ve üst bar olmadan çizilir / yalnızca ?mock=1.
//
// Sayfa modülü sözleşmesi:
//   export default async function render({ container, params, query, route }) {
//       ...container'a DOM ekle (textContent / js/ui/dom.js h()), veri için js/ui/view.js loadView() kullan...
//       return () => { /* isteğe bağlı: sayfadan çıkarken temizlik */ };
//   }
// Yeni sayfa eklemek = bu dizideki yer tutucu satırın `load` değerini kendi modülünüzle değiştirmek (ya da yeni satır eklemek).

const soon = () => import('./pages/yakinda.js');

export const routes = [
    { path: '#/dashboard', title: 'Dashboard', permissions: [], menu: { label: 'Dashboard', icon: '🏠' }, load: () => import('./pages/dashboard.js') },
    { path: '#/hesabim', title: 'Hesabım', permissions: [], menu: { label: 'Hesabım', icon: '👤' }, load: () => import('./pages/hesabim.js') },   // W1.6
    { path: '#/personel', title: 'Personel', permissions: ['staff.manage', 'audit.view'], menu: { label: 'Personel', icon: '👥' }, load: () => import('./pages/personel.js') },
    // W1.3: '#/personel/yeni' parametreli '#/personel/:id' satırından ÖNCE gelmelidir (ilk eşleşen kazanır).
    { path: '#/personel/yeni', title: 'Yeni personel', permissions: ['staff.manage'], load: () => import('./pages/personel-yeni.js') },
    { path: '#/personel/:id', title: 'Personel detayı', permissions: ['staff.manage'], load: () => import('./pages/personel-detay.js') },
    { path: '#/islem-gecmisi', title: 'İşlem geçmişi', permissions: ['audit.view'], menu: { label: 'İşlem geçmişi', icon: '📜' }, load: () => import('./pages/islem-gecmisi.js') },   // W1.6 (GB: Personel → İşlem geçmişi; sol menüde ayrı satır)
    { path: '#/subeler', title: 'Şubeler', permissions: [], ownerOnly: true, menu: { label: 'Şubeler', icon: '🏢' }, load: () => import('./pages/subeler.js') },
    { path: '#/subeler/:id', title: 'Şube detayı', permissions: [], ownerOnly: true, load: () => import('./pages/sube-detay.js') },
    { path: '#/kurulum', title: 'Kurulum', permissions: [], ownerOnly: true, bare: true, load: () => import('./pages/kurulum.js') },
    { path: '#/uyeler', title: 'Üyeler', permissions: ['members.register', 'members.cancel', 'members.freeze'], menu: { label: 'Üyeler', icon: '🧾' }, stage: 2, load: soon },
    { path: '#/uyelerim', title: 'Üyelerim', permissions: ['trainer.work'], menu: { label: 'Üyelerim', icon: '🏋️' }, load: () => import('./pages/uyelerim.js') },
    { path: '#/tahsilatlar', title: 'Tahsilatlar', permissions: ['payments.view', 'payments.adjust'], menu: { label: 'Tahsilatlar', icon: '💰' }, stage: 2, load: soon },
    { path: '#/envanter', title: 'Envanter', permissions: ['inventory.manage'], menu: { label: 'Envanter', icon: '🧰' }, stage: 3, load: soon },
    { path: '#/sube-icerik', title: 'Şube sayfası', permissions: ['hours.manage', 'content.manage', 'prices.manage'], menu: { label: 'Şube sayfası', icon: '📢' }, stage: 3, load: soon },
    { path: '#/dersler', title: 'Grup dersleri', permissions: ['classes.manage', 'trainer.work'], menu: { label: 'Grup dersleri', icon: '📅' }, stage: 4, load: soon },
    { path: '#/transferler', title: 'Transferler', permissions: ['transfers.prepare', 'transfers.approve'], menu: { label: 'Transferler', icon: '🔀' }, stage: 4, load: soon },
    { path: '#/raporlar', title: 'Raporlar', permissions: ['reports.branch'], menu: { label: 'Raporlar', icon: '📊' }, stage: 4, load: soon },
    { path: '#/ayarlar', title: 'Ayarlar · İşletme', permissions: [], ownerOnly: true, menu: { label: 'Ayarlar', icon: '⚙️' }, load: () => import('./pages/ayarlar.js') },
    { path: '#/yardim', title: 'Yardım', permissions: [], menu: { label: 'Yardım', icon: '❓' }, stage: 2, load: soon },

    // Menüde görünmeyen rotalar
    // W1.6 genel arama sonuçlarının gittiği detay yolları. Üye detayı W2.1, personel detayı W1.3 yazınca bu satırların load değeri değişir (yoksa yakında yer tutucusu).
    { path: '#/uyeler/:id', title: 'Üye detayı', permissions: ['members.register', 'members.cancel', 'members.freeze', 'trainer.work'], stage: 2, load: soon },
    { path: '#/ui-demo', title: 'Bileşen demosu', permissions: [], mockOnly: true, menu: { label: 'Bileşen demosu', icon: '🎨' }, load: () => import('./pages/ui-demo.js') },
    { path: '#/403', title: 'Yetki yok', permissions: [], load: () => import('./pages/403.js') },
    { path: '#/sifre-belirle', title: 'Şifre belirle', permissions: [], bare: true, load: () => import('./pages/sifre-belirle.js') },
    { path: '#/giris', title: 'Giriş', permissions: [], public: true, bare: true, load: () => import('./pages/giris.js') },
];

export const notFoundRoute = { path: '#/404', title: 'Sayfa bulunamadı', permissions: [], load: () => import('./pages/404.js') };
