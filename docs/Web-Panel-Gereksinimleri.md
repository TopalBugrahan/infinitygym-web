# Infinity Gym Web Paneli · Gereksinimler ve Yol Haritası

**Tarih** 12 Aralık 2026
**Depo** `infinitygym-web` · canlı adres https://topalbugrahan.github.io/infinitygym-web/
**Ana kaynak** `InfinityGym/docs/InfinityGym-Urun-ve-Teknik-Gereksinimler.md` (bu belgede "ürün belgesi")

Bu belge, ürün belgesindeki gereksinimlerden yalnızca **web paneline** ait olanları çıkarır. Bunları sayfa, yetki ve teslim sırasına göre düzenler. Mobil uygulamaya özel konular (Android ekranları, üyenin telefonundaki seans akışı, beslenme ve su takibi) kapsam dışındadır. Bu konular yalnızca web panelini etkiledikleri yerde anılır.

---

## 1. Mevcut durum ve sorunlar

| Konu | Durum | Etkisi |
| --- | --- | --- |
| GitHub Pages yolları | `index.html` içinde `/panel.css` ve `/panel.mjs`, `panel.mjs` içinde `/config.json` mutlak yolla çağrılıyor. Site `/infinitygym-web/` alt yolunda yayınlandığı için bu dosyalar 404 veriyor. | Canlı panelde stil, JS ve yapılandırma yüklenmiyor, giriş çalışmıyor. Yolların göreli yapılması (`./panel.css` gibi) gerekir. |
| Tek sayfa yapısı | Giriş, üye listesi ve antrenör program formu tek ekranda, `hidden` bayraklarıyla yönetiliyor. | Yeni sayfa eklenemiyor, role göre menü yok. |
| Rol modeli | Backend'de yalnızca `manager` ve `trainer` rolleri var. Her personel tek bir şubeye bağlı (`gym_private.staff.branch_id`). | İşletme yöneticisi, kayıt görevlisi, çoklu şube görevi ve "bir şubede yönetici, diğerinde antrenör" senaryosu desteklenmiyor. |
| Personel yönetimi | Personel yalnızca SQL seed ile ekleniyor. Panelden kullanıcı oluşturma, rol verme veya iptal etme yok. | Admin, ekibini panelden kuramıyor. |
| İşletme kaydı | `branches` tablosu var, `businesses` tablosu yok. | İşletme sınırı ve işletme geneli yetki tanımlanamıyor. |
| Üyelik verisi | Üyede yalnızca `membership_status` (active/expired) ve `expires_on` alanları var. | Başlangıç tarihi, şube erişimi, dondurma, iptal türü ve tahsilat kaydı yok. |
| Güvenlik başlıkları | `server.mjs` yerelde Content-Security-Policy, `X-Content-Type-Options` ve `Referrer-Policy` başlıklarını gönderiyor. GitHub Pages özel HTTP başlığı gönderemiyor. | Canlı sitede bu korumalar yok. CSP ve referrer kuralı `index.html` içine `<meta http-equiv>` ile yazılmalı. `frame-ancestors` meta ile çalışmadığı için tıklama hırsızlığına (clickjacking) karşı JS tabanlı koruma eklenmeli. Özel alan adına geçildiğinde başlıklar sunucu/CDN tarafında verilmeli. |
| Ortam ayrımı | Pages sitesi staging veritabanına bağlı ama ekranda bunu gösteren bir işaret yok. | Test verisi gerçek sanılabilir. |

---

## 2. Yetki modeli

Ürün belgesindeki bölüm 3 ("Görev ve yetki dağılımı") başlangıç noktasıdır. Bu panelde yetki **kişiye** verilir. Owner her personel için hangi yetkilerin açık olduğunu tek tek işaretler. "Şube yöneticisi", "Resepsiyon" ve "Antrenör" artık yetkiyi belirleyen roller değildir. Bunlar ekranda görünen bir **unvan** ve yeni personel eklenirken önerilen bir **başlangıç şablonudur**.

**Örnek:** Owner Buğra'dır. Ekipte Ayşe, Ahmet ve Mehmet var.
- Ayşe'ye 17 yetkinin hepsi verilir.
- Ahmet'e yalnızca 3 yetki verilir: Üye kaydı, Üyelik iptali, Dondurma ve geçici erişim.
- Mehmet'e yalnızca 1 yetki verilir: Antrenörlük.

Her biri menüde yalnızca yetkisi olan sayfaları görür. Sunucu her işlemde kişinin o yetkiye sahip olup olmadığını kontrol eder.

**Yetki her zaman işlem yapılan şube için hesaplanır.** Yetkiler kişi ve şube ikilisine (görev) bağlıdır. Ahmet Kadıköy'de 3, Ataşehir'de 1 yetkiye sahip olabilir. Kişi birden fazla şubede çalışıyorsa owner "Tüm şubelerinde aynı" seçeneğiyle tek seferde ayar yapabilir (bölüm 3.7).

### 2.1 Owner (işletme yöneticisi)

Owner, işletmenin tüm şubelerinde 1–17 numaralı yetkilerin **hepsine** sahiptir ve bunlar kapatılamaz. Antrenörlük (16) dahildir: owner ekibe hoca olarak da girebilir. Yetki ekranında owner'ın satırı kilitlidir ve yetkiler adlarıyla (Antrenörlük dahil) gösterilir. Gizlilik sınırı owner için de geçerlidir: owner bir üyenin performans ve ölçüm verisini yalnızca o üyeye **aktif atanmışsa** görür (bölüm 2.4).

Aşağıdaki işlemleri **yalnızca owner** yapar. Bunlar yetki listesinde yer almaz ve başka kimseye verilemez:
- Şube açma, düzenleme ve pasife alma.
- Başka bir kişiyi owner yapma.
- Personele yetki verme ve yetkisini alma (yetki ekranı).
- Personel hesabını tamamen devre dışı bırakma.
- Şubeler arası gelir ve üye karşılaştırması.

Birden fazla owner olabilir (ortaklar için). Son owner kaldırılamaz.

### 2.2 Yetki listesi (17 yetki)

| # | Grup | Yetki | Kapsadığı işlemler | Açtığı menü |
| :-: | --- | --- | --- | --- |
| 1 | Personel | **Personel yönetimi** | Kendi şubesine resepsiyon ve antrenör unvanıyla personel ekleme, görevden alma, geçici şifre atama | Personel |
| 2 | Personel | **İşlem geçmişi** | Şubedeki personel ve yetki işlemlerinin kaydını görme | Personel → İşlem geçmişi |
| 3 | Üye | **Üye kaydı ve yenileme** | Yeni kayıt, yenileme, şube erişimi seçme, tahsilat girişi, QR aktivasyon kodu, antrenör ataması, CSV aktarımı | Üyeler |
| 4 | Üye | **Üyelik iptali** | Hemen iptal et, dönem sonunda bitir | Üyeler (iptal butonu) |
| 5 | Üye | **Dondurma ve geçici erişim** | Dondurma tarihleri, geçici şube erişimi | Üyeler (ilgili butonlar) |
| 6 | Üye | **Transfer hazırlama** | Kalıcı transfer taslağı oluşturma | Transferler |
| 7 | Üye | **Transfer onayı** | Taslak transferi onaylama veya reddetme | Transferler (onay) |
| 8 | Tahsilat | **Tahsilatları görme** | Şubenin tahsilat listesi ve toplamları | Tahsilatlar |
| 9 | Tahsilat | **Tahsilat düzeltme ve iade** | Hatalı kaydı düzeltme, gerçekleşen iadeyi kaydetme | Tahsilatlar (düzeltme) |
| 10 | Şube | **Envanter** | Ekipman ve alan seçimi, hareket hariç tutma, yayımlama | Envanter |
| 11 | Şube | **Çalışma saatleri** | Haftalık saatler, tatil, özel açılış ve kapanış | Şube sayfası |
| 12 | Şube | **Duyuru ve kampanya** | Oluşturma, yayımlama, kaldırma | Şube sayfası |
| 13 | Şube | **Üyelik fiyatları** | Paket ve fiyat tanımlama | Şube sayfası |
| 14 | Şube | **Grup dersi yönetimi** | Herhangi bir dersi iptal etme, saatini değiştirme, başka antrenöre devretme | Grup dersleri |
| 15 | Rapor | **Şube raporları** | Kendi şubesinin gelir, yeni kayıt ve üye sayıları | Raporlar |
| 16 | Antrenör | **Antrenörlük** | Üyeye antrenör olarak atanabilme, atanmış üyeye program hazırlama, performans ve ölçüm okuma, kalori/makro/su hedefi girme, antrenör kodu üretme, kendi grup dersini açma, ders devralma | Üyelerim, Grup dersleri |
| 17 | Veri | **Dışa aktarma** | Yetkisi olduğu sayfalardaki listeleri (üyeler, tahsilatlar, raporlar) Excel/CSV olarak indirme | Sayfalardaki "Dışa aktar" butonu |

Bu liste kesinleşmeden önce gözden geçirilecektir (bölüm 9). Yetkiler bilerek işlem grubu düzeyinde tutulmuştur. Örneğin "QR kodu üretme" ayrı bir yetki değildir, çünkü üye kaydı yapan kişinin QR da üretebilmesi gerekir.

### 2.3 Unvan şablonları

Yeni personel eklenirken seçilen unvan, yetki kutularını aşağıdaki gibi önceden işaretler. Owner kaydetmeden önce kutuları istediği gibi değiştirebilir. Şablon yalnızca başlangıç içindir. Sonradan şablonda yapılan bir değişiklik mevcut personelin yetkilerini değiştirmez.

| Unvan | Önceden işaretli yetkiler | Adet |
| --- | --- | :-: |
| Şube yöneticisi | 1–11, 14 | 12 |
| Resepsiyon | 3, 4, 5, 6 | 4 |
| Antrenör | 10, 16 | 2 |
| Özel | Hiçbiri, owner tek tek seçer | 0 |

Şablonlar ürün belgesindeki dağılımı izler. Fiyat, kampanya, şube raporu ve dışa aktarma (12, 13, 15, 17) ürün belgesinde "merkez belirler" diye açık bırakıldığı için hiçbir şablonda işaretli değildir. Owner isterse kişiye verir.

### 2.4 Değişmez kurallar

Bu kurallar güvenlik ve gizlilik sınırıdır. Hiçbir yetki ayarıyla değiştirilemez.
- Personel yalnızca görevli olduğu şubede işlem yapar. Hiçbir yetki başka şubeye erişim vermez.
- Kimse kendi yetkisini değiştiremez.
- Personel yönetimi yetkisi olan kişi yeni personel eklerken yalnızca Resepsiyon veya Antrenör şablonunu kullanabilir ve yalnızca kendisinde olan yetkileri verebilir. Yetkileri sonradan tek tek değiştirmek yalnızca owner'ın işidir.
- Owner dahil hiçbir personel üyenin kişisel programını, kişisel notlarını, yemek günlüğünü veya su kayıtlarını panelde göremez.
- Antrenörlük yetkisi olan kişi programı ve performansı yalnızca aktif atandığı üyeler için görür. Bu sınır genişletilemez.

---

## 3. Kullanıcı ve giriş sistemi (1. aşama, öncelikli)

### 3.1 İlk yönetici

- İlk yönetici hesabı mevcut `demo-yonetici@infinitygym.example` hesabıdır (Ece Yılmaz, bugün `manager`).
- Bu hesap güvenilir bir SQL işlemiyle (migration veya tek seferlik yönetim betiği) **işletme yöneticisi (`owner`)** yapılır ve "Infinity Gym" işletmesine bağlanır.
- Ürün belgesi bölüm 15.4 gereği **"ilk giriş yapan otomatik admin olur" türü bir akış açılmaz.** İşlem tekrar çalıştırıldığında ikinci bir işletme veya ikinci bir owner kaydı oluşmamalıdır.
- Tüm sonraki personel bu owner tarafından panelden oluşturulur.

### 3.2 Personel hesabı oluşturma: Edge Function ve ilk şifre

Supabase'de kullanıcı oluşturmak service-role anahtarı ister ve bu anahtar tarayıcıya giremez. Bu yüzden hesap açma işini bir Edge Function üstlenir.

**Akış**
1. Owner veya personel yönetimi yetkisi olan kişi **Personel → Yeni personel** formunu açar.
2. Formu doldurur: ad soyad, e-posta, geçici şifre (panel güçlü bir şifre önerebilir), görev yapacağı şube veya şubeler, unvan ve yetkiler, isteğe bağlı başlangıç ve bitiş tarihi. Unvan seçildiğinde yetki kutuları şablona göre işaretlenir (bölüm 2.3). Owner kutuları değiştirebilir, personel yönetimi yetkisi olan kişi değiştiremez.
3. Panel, kullanıcının oturum token'ıyla `staff-create` Edge Function'ını çağırır.
4. Edge Function sırasıyla şunları yapar:
   - Çağıranın oturumunu doğrular.
   - Çağıranın yetkisini kontrol eder. Owner her şubeye her yetkiyle ekleyebilir. Personel yönetimi yetkisi olan kişi yalnızca kendi şubesine, Resepsiyon veya Antrenör şablonuyla ve kendisinde olan yetkilerle ekleyebilir (bölüm 2.4).
   - Service-role ile Auth kullanıcısını `email_confirm = true` olarak oluşturur ve `must_change_password = true` işaretini koyar.
   - Personel kaydını, şube görevlerini ve yetkileri tek işlemde yazar.
   - İşlem geçmişine kayıt düşer.
   - İstemcinin gönderdiği istek kimliği (`request_id`) ile tekrarlanan isteğin ikinci hesap açmasını engeller.
5. Geçici şifre personele yüz yüze veya güvenli bir kanaldan iletilir. **E-posta gönderilmez**, bu yüzden SMTP gerekmez.
6. Personel ilk girişte zorunlu **Şifre belirle** ekranına yönlenir. Şifreyi değiştirmeden başka sayfa açılmaz.

**Hata durumları**
- E-posta zaten bir personele aitse: "Bu e-posta zaten kayıtlı. Mevcut personele görev ekleyin."
- E-posta bir üye hesabına aitse: işlem reddedilir. Üye ile personel hesabının nasıl ayrılacağı açık bir karardır (bölüm 9).
- Yetki yoksa 403 döner ve "Bu şubede bu yetkiyle personel ekleme yetkiniz yok." mesajı gösterilir.

### 3.3 Giriş ve oturum

- E-posta ve şifre ile Supabase Auth girişi yapılır. Kendi kendine kayıt kapalıdır ve girişte "Kayıt ol" bağlantısı bulunmaz.
- Girişten sonra panel `gym_staff_context` çağrısıyla kişinin aktif görevlerini alır: şube, unvan, yetkiler, geçerlilik.
  - Aktif görevi yoksa: "Hesabınızın aktif bir görevi yok. Yöneticinizle görüşün." mesajı gösterilir ve oturum kapatılır.
  - Tek şubede görevliyse panel doğrudan o şubede açılır.
  - Birden çok şubede görevliyse üst bardaki **şube seçici** son seçilen şubeyle açılır.
  - Owner için şube seçicide ek olarak **Tüm şubeler** seçeneği bulunur.
- **Şube değişimi:** açık formda kaydedilmemiş değişiklik varsa kullanıcı uyarılır. Değişimden sonra önceki şubeye ait liste ve önbellek verisi temizlenir ve yeni şubeden yeniden yüklenir. Bu, ürün belgesindeki "açık formun yanlış şubeye kaydı engellenir" kuralının karşılığıdır.
- Menü ve sayfalar **seçili şubedeki yetkiler** üzerinden hesaplanır (bölüm 4). Sunucu her istekte yetkiyi yeniden doğrular. İstemcideki yetki listesi yalnızca arayüzü şekillendirmek için kullanılır.
- Oturum süresi dolarsa (401) giriş ekranına dönülür ve "Oturum sona erdi" mesajı gösterilir.
- **Şifremi unuttum:** ilk sürümde e-posta gönderimi yoktur. Owner veya personel yönetimi yetkisi olan kişi personel detayından **Geçici şifre ata** işlemini yapar. Bu işlem de Edge Function üzerinden çalışır, `must_change_password` bayrağını yeniden açar ve personelin mevcut oturumlarını sonlandırır.
- **Çıkış:** sunucudaki oturum kapatılır ve bellek temizlenir.
- **Ortak bilgisayar ve ekran kilidi.** Resepsiyon bilgisayarını gün içinde birden fazla kişi kullanır. Bu yüzden:
  - Belirli bir süre işlem yapılmazsa (varsayılan 10 dakika, işletme ayarlarından değiştirilebilir) ekran kilitlenir. Kilit ekranında yalnızca kişinin adı ve şifre alanı görünür, arkadaki üye veya para bilgisi gizlenir.
  - Kilit ekranında **Başka kullanıcıyla giriş** butonu bulunur. Bu buton önceki oturumu tamamen kapatır ve bellekteki veriyi temizler.
  - Üst barda her zaman görünen **Kullanıcı değiştir** butonu aynı işlemi kilit beklemeden yapar.
  - Kaydedilmemiş bir form varsa kilitlenme formu silmez. Aynı kişi kilidi açarsa form kaldığı yerden devam eder. Başka kişi giriş yaparsa form atılır.
  - Kilitleme süresi dolmadan sekme kapatılırsa tarayıcıda oturum bilgisi bırakılmaz. Token kalıcı depolamaya yazılmaz, yalnızca sekme belleğinde tutulur.
  - Panelde **Beni hatırla** seçeneği yoktur.

### 3.4 Görev değişikliği ve yetki iptali

- Bir görev (kişi ve şube ikilisi, yetkileriyle birlikte) **Görevden al** ile sona erdirilir. Kayıt silinmez; bitiş zamanı ve işlemi yapan kişi saklanır.
- Görev bittiği andan itibaren sunucu o şubedeki tüm istekleri reddeder. Bu, açık kalmış formlar ve antrenörün üye telefonundaki oturumu için de geçerlidir.
- Personelin hiç aktif görevi kalmazsa hesap **pasif** olur. Owner, hesabı tamamen **devre dışı bırak** işlemiyle kapatabilir (Auth tarafında oturumları iptal edilir).
- Antrenör görevden alındığında aktif üye atamaları için ne yapılacağı (resepsiyona uyarı listesi düşmesi önerilir) bölüm 9'da açık karar olarak duruyor.
- Son aktif owner görevden alınamaz.

### 3.5 İşlem geçmişi (audit)

Panelde yapılan her **değiştirici işlem** kaydedilir: kim yaptı, ne zaman, hangi işletme ve şubede, hangi işlemi yaptı, hedef kim ve önceki ile yeni değer neydi. Kayıt yalnızca eklenir; düzenlenemez ve silinemez.

Kayıt altına alınan işlemler:
- **Personel ve yetki:** personel ekleme, görevden alma, yetki ekleme ve kaldırma, geçici şifre, hesabı kapatma, owner atama.
- **Üyelik:** yeni kayıt, yenileme, tarih değişikliği, şube erişimi değişikliği, iptal (türüyle birlikte), dondurma, geçici erişim, transfer hazırlama ve onayı, antrenör ataması ve değişikliği, QR kodu üretimi, mükerrer kayıt birleştirme.
- **Para:** tahsilat girişi, düzeltme (eski ve yeni tutar), iade.
- **Şube:** şube açma ve kapatma, fiyat değişikliği, kampanya ve duyuru yayımlama veya kaldırma, çalışma saati değişikliği, envanter yayını, grup dersi iptali, saat değişikliği ve devri.
- **Veri:** dışa aktarma (hangi liste, kaç satır), KVKK silme ve anonimleştirme işlemleri.
- **Ayarlar:** işletme ayarlarındaki her değişiklik.

Nerede görünür:
- **Personel → İşlem geçmişi:** owner tüm kayıtları, işlem geçmişi yetkisi olan kişi kendi şubesine ait kayıtları görür. Kişiye, işlem türüne ve tarihe göre filtrelenir.
- **Üye detayı → Geçmiş** sekmesi: o üyeye ait işlemler. Örnek: "12 Ara 14:05 · Ahmet Y. · Üyelik iptal edildi (dönem sonunda)". Üye detayını görebilen herkes bu sekmeyi görür.
- **Tahsilat detayı:** düzeltme ve iade zinciri.

Kayıtlarda şifre, kişisel sağlık verisi, yemek veya su kaydı tutulmaz. Kişisel veri, işlem için gereken en azla sınırlıdır (örneğin üye adı yerine üye kimliği ve görüntüleme anında çözülen ad).

### 3.6 İlk kurulum ve şube yönetim modeli

Owner'ın sistemi kurma sırası şöyledir: **işletme → şubeler → (isteğe bağlı) şube yöneticileri → diğer personel.**

**İlk kurulum sihirbazı**
1. Owner ilk girişte şifresini belirledikten sonra işletmede hiç aktif şube yoksa Dashboard yerine **Kurulum** ekranı açılır.
2. **Adım 1 · İşletme bilgisi (zorunlu):** marka adı. Mevcut kayıt varsa ad önceden dolu gelir.
3. **Adım 2 · Şubeler (zorunlu):** owner en az bir şube ekler (ad, adres, takvim bölgesi). Aynı ekranda birden fazla şube eklenebilir. Şube eklemeden kurulum bitmez.
4. **Adım 3 · Şube yöneticileri (isteğe bağlı):** her şube için iki seçenek sunulur:
   - **Yöneticiyi şimdi ata:** yeni personel formu açılır ya da var olan bir personel seçilir.
   - **Şubeyi ben yöneteceğim:** owner şubeyi doğrudan yönetir ve ayrıca görev kaydı açılmaz.
   Tek şubeli işletmede bu adımda varsayılan seçenek "Şubeyi ben yöneteceğim" olur.
5. **Adım 4 · Ekip (isteğe bağlı):** resepsiyon ve antrenör eklenir. Kurulum bu adım atlanarak da tamamlanabilir.
6. **İlerleme ayrıca saklanmaz, veriden anlaşılır.** İşletme adı ve en az bir aktif şube varsa kurulum tamamlanmış sayılır. Sihirbaz bundan önce yarıda bırakılırsa owner bir sonraki girişte yine sihirbazı görür ve girilen bilgiler dolu gelir. Zorunlu kısım bittikten sonra 3. ve 4. adımlar atlanmış olsa bile **Dashboard'da "Kurulumu tamamla" kartı** çıkar: yöneticisi olmayan şubeler (owner yönetiyor) ve henüz personel eklenmemiş olması gösterilir. Owner kartı kapatabilir. "Şubeyi ben yöneteceğim" seçimi ayrıca kaydedilmez; yöneticisi olmayan şube zaten "Owner yönetiyor" olarak görünür.

Mevcut staging ortamında "Merkez Şube" zaten bulunduğu için `demo-yonetici` kurulum ekranını görmez. Bu ekran yeni işletmeler veya temiz kurulum içindir.

**Tek şube ve çok şube davranışı**

| Durum | Panel davranışı |
| --- | --- |
| Tek şube, şube yöneticisi yok | Şube seçici ve "Tüm şubeler" görünümü gizlenir. Owner tüm şube işlemlerini kendisi yapar. Hiçbir uyarı gösterilmez, çünkü bu normal bir durumdur. |
| Tek şube, şube yöneticisi var | Owner ve yönetici aynı işlemleri yapabilir. Personel ekranında yönetici rozeti görünür. |
| Çok şube | Şube seçici ve "Tüm şubeler" görünür. **Şubeler** listesinde her şubenin yöneticisi gösterilir. Yöneticisi olmayan şubelerde "Owner yönetiyor" etiketi bulunur. Bu bir hata değil, bilgi etiketidir. |
| Tek şubeden çok şubeye geçiş | İkinci şube eklendiğinde mevcut üyeler, personel görevleri ve kayıtlar ilk şubede kalır. Şube seçici kendiliğinden görünür hale gelir. Owner'a "Yeni şube için yönetici atamak ister misiniz?" diye sorulur. |

**Şube yöneticisi atama**
- Owner bunu iki yerden yapabilir: **Şubeler → Şube detayı → Yönetici ata** ya da **Personel → Görev ekle**. İki yol da aynı işlemi kullanır.
- Bir şubede birden fazla şube yöneticisi olabilir (örneğin vardiyalı çalışan iki yönetici), ve bunların yetkileri birbirinden farklı olabilir. Bir kişi birden fazla şubenin yöneticisi olabilir.
- Şubenin son yöneticisi görevden alındığında şube tekrar "Owner yönetiyor" durumuna döner. Bekleyen onaylar (transfer gibi) owner'ın listesine düşer.

**Owner'ın ek görevleri**
- Owner'ın Antrenörlük dahil tüm yetkileri zaten açıktır (bölüm 2.1). Bu yüzden **Üyelerim** menüsü owner'da her şubede görünür; kendisine atanmış üye yoksa liste boştur ve "Size atanmış üye yok" yazar.
- Owner'ın hiçbir yetkisi için ayrıca şube görevi açılmaz.

"Şube yöneticisi" bu bölümde, o şubede **Şube yöneticisi unvanı** taşıyan kişi anlamına gelir. Şube listesindeki "Owner yönetiyor" etiketi bu unvana bakar. Onay gerektiren işlemler (örneğin transfer onayı) unvana göre değil, şubede **ilgili yetkiye sahip** kişilere ve owner'a düşer.

**Şube pasife alındığında**
- O şubedeki tüm personel görevleri aynı anda sona erer ve işlem geçmişine yazılır.
- Personelin başka şubede görevi varsa hesabı çalışmaya devam eder. Hiç görevi kalmayan hesap pasif olur.
- İşletmenin son aktif şubesi pasife alınamaz.

### 3.7 Yetki ekranı (owner kişiye yetki verir)

**Ekran:** **Personel → Kişi detayı → Yetkiler** sekmesi. Bu sekmede düzenleme yalnızca owner'a açıktır. Diğer personel kendi yetkilerini **Hesabım** sayfasında salt okunur olarak görür.

**Akış**
1. Owner personel listesinden kişiyi açar ve **Yetkiler** sekmesine geçer.
2. Kişi birden fazla şubede görevliyse üstte şube sekmeleri bulunur. **Tüm şubelerinde aynı** anahtarı açıksa tek bir liste görünür ve kaydedilen değer tüm görevlerine uygulanır. Tek şubeli işletmede şube sekmesi görünmez.
3. Bölüm 2.2'deki 17 yetki gruplar halinde onay kutusu olarak listelenir. Her satırda yetkinin kısa açıklaması bulunur.
4. Hızlı seçim butonları: **Tümünü seç**, **Temizle** ve şablonlar (**Şube yöneticisi**, **Resepsiyon**, **Antrenör**). Şablon butonu kutuları işaretler; owner kaydetmeden önce değiştirebilir.
5. Ekranın üstünde sayaç bulunur: "Ahmet · Kadıköy · 3 / 17 yetki".
6. **Kaydet** öncesi değişiklik özeti gösterilir. Örnek: "Ahmet Y. · Kadıköy · Eklenen: Üyelik iptali · Kaldırılan: Tahsilatları görme".

**Örnek:** Buğra (owner) Ayşe'nin sayfasında **Tümünü seç** der ve kaydeder; Ayşe 17 yetkiye sahip olur. Ahmet'te Üye kaydı, Üyelik iptali ve Dondurma kutularını işaretler (3 yetki). Mehmet'te yalnızca Antrenörlük kutusunu işaretler (1 yetki). Ayşe'nin menüsünde tüm sayfalar görünür, Ahmet yalnızca Üyeler'i, Mehmet yalnızca Üyelerim'i görür. Hepsi Dashboard ve Hesabım sayfalarını görür.

**"Tüm yetkiler" owner ile aynı şey değildir.** Ayşe 17 yetkinin hepsine sahip olsa bile bölüm 2.1'deki owner'a özel işlemleri (şube açma, yetki verme, owner atama, hesabı devre dışı bırakma, şubeler arası karşılaştırma) yapamaz. Ayşe'nin bunları da yapması isteniyorsa owner yapılmalıdır.

**Toplu bakış:** **Personel** listesinde "Yetki tablosu" görünümü bulunur. Satırlar kişiler, sütunlar yetkilerdir ve seçili şubeye göre gösterilir. Owner bu görünümde kimin neye yetkili olduğunu tek bakışta görür. Hücrelerden doğrudan düzenleme yapılabilmesi önerilir.

**Değişikliğin etkisi**
- Değişiklik kaydedildiği anda sunucuda geçerli olur. Kaldırılan yetkiyle açık kalmış bir formdan yapılan kayıt reddedilir. Kişinin menüsü bir sonraki sayfa yüklemesinde veya şube değişiminde güncellenir.
- Yetkinin kaldırılması geçmiş kayıtları değiştirmez. Örneğin daha önce açılmış kampanya yayında kalır; yetkisi olan biri kaldırana kadar durur.
- Antrenörlük yetkisi kaldırılırsa kişinin aktif üye atamaları için bölüm 9'daki karar uygulanır.
- Her değişiklik işlem geçmişine yazılır: kim, kime, hangi şubede, hangi yetkiyi ekledi veya kaldırdı.
- Yetkisi kalmayan görev otomatik olarak silinmez. Kişi o şubede yalnızca Dashboard ve Hesabım sayfalarını görür.

**Panel davranışı**
- `gym_staff_context`, seçili şube için kişinin yetki listesini döner. Menü ve butonlar bu listeye göre gösterilir veya gizlenir.
- Bu liste yalnızca arayüz içindir. Sunucu her işlemde yetkiyi kendisi yeniden kontrol eder.

### 3.8 Yetki ekranının arayüzü: farkı ekran anlatmalı

Owner ve personel yetki adlarını okuyarak ne işe yaradıklarını anlamak zorunda kalmamalıdır. Ekran her yetkiyi sade bir dille ve örnekle anlatır, seçimin sonucunu da anında gösterir.

**Ekran düzeni (masaüstü)**

```
┌──────────────────────────────────────────────┬──────────────────────────────┐
│ Ahmet Yılmaz · Kadıköy        3 / 17 yetki   │  AHMET PANELDE NE GÖRECEK?   │
│ [Tümünü seç] [Temizle] Şablon: [Yönetici]    │                              │
│                       [Resepsiyon] [Antrenör]│  Menü                        │
├──────────────────────────────────────────────┤   ✓ Dashboard                │
│ 👥 ÜYELER  · Üyelerle ilgili günlük işler     │   ✓ Üyeler                   │
│ ┌──────────────────────────────────────────┐ │   ✓ Hesabım                  │
│ │ [✓] Üye kaydı ve yenileme                │ │                              │
│ │     Yeni üye kaydeder, üyeliği yeniler,  │ │  Yapabilecekleri             │
│ │     ödeme girer, QR kod üretir.          │ │   • Yeni üye kaydı           │
│ │     Örnek: Yeni gelen üyeyi kaydeder ve  │ │   • Üyelik iptali            │
│ │     aldığı 20.000 TL'yi girer.           │ │   • Dondurma                 │
│ │     Açılır: Üyeler sayfası               │ │                              │
│ └──────────────────────────────────────────┘ │  Yapamayacakları             │
│ ┌──────────────────────────────────────────┐ │   ✗ Tahsilat toplamlarını    │
│ │ [✓] Üyelik iptali             ⚠ Hassas   │ │     göremez                  │
│ │     ...                                  │ │   ✗ Fiyat değiştiremez       │
│ └──────────────────────────────────────────┘ │   ✗ Personel ekleyemez       │
│ 💰 PARA · Tahsilat ve iade                    │                              │
│ ...                                          │  [Değişiklikleri kaydet]     │
└──────────────────────────────────────────────┴──────────────────────────────┘
```

Mobil genişlikte sağdaki önizleme panelin altına iner ve "Ahmet ne görecek?" başlıklı, açılıp kapanan bir bölüm olur.

**1. Her yetki bir kart olarak gösterilir.** Kartta şunlar bulunur:
- Onay kutusu ve yetkinin adı.
- **Ne işe yarar:** tek cümlelik sade açıklama.
- **Örnek:** salondan somut bir durum.
- **Açılır:** bu yetkiyle görünür hale gelen menü veya butonlar.
- Gerekiyorsa **⚠ Hassas** etiketi.
Kart metinleri aşağıdaki tablodadır. Teknik terim kullanılmaz.

**2. Yetkiler gündelik dille gruplanır.** Her grubun ikonu ve bir satırlık açıklaması vardır:
- 👥 **Ekip:** personel ekleme ve kayıtları görme.
- 🧾 **Üyeler:** üyelerle ilgili günlük işler.
- 💰 **Para:** tahsilat ve iade.
- 🏢 **Şube:** şubenin bilgileri ve içerikleri.
- 📊 **Raporlar:** şubenin genel durumu.
- 🏋️ **Antrenörlük:** üyelere hocalık.
- 📤 **Veri:** listeleri bilgisayara indirme.

**3. Canlı önizleme: "Bu kişi panelde ne görecek?"** Sağdaki panel kutular işaretlendikçe anında güncellenir. Üç bölümü vardır:
- Kişinin göreceği **menü**.
- **Yapabilecekleri.**
- En sık merak edilen işler içinden **Yapamayacakları.**
Owner farkı okuyarak değil, sonucu görerek anlar. Önizleme gerçek üye veya para verisi göstermez; yalnızca menü ve işlem listesidir.

**4. Hassas yetkiler işaretlenir ve onay ister.** Para veya üyelik kaybına ya da kişisel verinin salon dışına çıkmasına yol açabilen yetkiler **⚠ Hassas** etiketi taşır: 1 Personel yönetimi, 4 Üyelik iptali, 9 Tahsilat düzeltme ve iade, 13 Üyelik fiyatları, 17 Dışa aktarma. Bu yetkilerden biri açılırken kısa bir onay penceresi çıkar. Örnek metin: "Ahmet üyelikleri iptal edebilecek. İptal edilen üye salona giremez. Devam edilsin mi?"

**5. Birbirini tamamlayan yetkiler için ipucu gösterilir.** Bu ipuçları engel değildir; owner yine istediğini seçer.
- 9 açık, 8 kapalı: "Ahmet tahsilat düzeltebilecek ama tahsilat listesini göremeyecek. Tahsilatları görme yetkisini de açmak ister misiniz?"
- 7 açık, 6 kapalı: herhangi bir ipucu gösterilmez, çünkü onaylayanın hazırlaması gerekmez.
- 4 veya 5 açık, 3 kapalı: "Ahmet üyeleri arayıp iptal veya dondurma yapabilecek, yeni üye kaydedemeyecek."

**6. Şablon butonları ne yaptığını gösterir.** Şablonun üzerine gelindiğinde veya dokunulduğunda hangi yetkileri işaretleyeceği listelenir. Şablon uygulandıktan sonra değişen kutular kısa süre vurgulanır.

**7. Kaydetmeden önce sade bir özet gösterilir.** Örnek: "Ahmet artık **üyelik iptal edebilecek**. Ahmet artık **tahsilat listesini göremeyecek**." Yetki adları değil, sonuçlar yazılır.

**8. Personel listesinde yetkiler bir bakışta görünür.** Her kişinin satırında "3 / 17" sayısı ve açık olan grupların ikonları yer alır (örneğin 🧾 💰). İkonun üzerine gelince o gruptaki açık yetkiler listelenir. "Yetki tablosu" görünümünde sütun başlıkları kısa adlardır ve üzerine gelince kart açıklaması çıkar.

**Personelin kendi tarafında**
- **Hesabım → Yetkilerim** bölümü aynı kartları salt okunur olarak gösterir: "Yapabileceklerim" ve "Yapamadıklarım". Personel bir şeyi neden yapamadığını buradan anlar.
- Sayfalarda yetkisi olmayan işlemin butonu gizlenir. Kişi sayfayı görüp yalnızca bir işlemi yapamıyorsa butonun yerinde kısa bir not bulunur. Örnek: "Üyelik iptali yetkiniz yok. Yöneticinize başvurun."
- Yetkisi değiştiğinde kişi bir sonraki girişte veya sayfa yenilemede tek seferlik bir bilgi görür. Örnek: "Yetkileriniz güncellendi: Üyelik iptali eklendi."

**Kart metinleri**

| # | Yetki | Ne işe yarar | Örnek | Açılır | Hassas |
| :-: | --- | --- | --- | --- | :-: |
| 1 | Personel yönetimi | Ekibe yeni kişi ekler, görevden alır, şifre yeniler. | Yeni başlayan resepsiyon görevlisinin hesabını açar. | Personel | ⚠ |
| 2 | İşlem geçmişi | Panelde kimin ne yaptığını görür. | "Dün bu üyeyi kim iptal etti?" sorusunun cevabını bulur. | Personel → İşlem geçmişi | |
| 3 | Üye kaydı ve yenileme | Yeni üye kaydeder, üyeliği yeniler, ödemeyi girer, QR kod üretir, antrenör atar. | Yeni gelen üyeyi kaydeder ve aldığı 20.000 TL'yi girer. | Üyeler | |
| 4 | Üyelik iptali | Üyeliği hemen veya dönem sonunda bitirir. | "Artık gelmeyeceğim" diyen üyenin üyeliğini kapatır. | Üyeler → İptal | ⚠ |
| 5 | Dondurma ve geçici erişim | Üyeliği belirli tarihler için dondurur, başka şubeye geçici giriş izni verir. | Tatile giden üyenin üyeliğini 2 hafta dondurur. | Üyeler → Dondur, Geçici erişim | |
| 6 | Transfer hazırlama | Üyenin ana şubesini değiştirme talebini hazırlar. | Taşınan üyenin Beşiktaş'a geçiş talebini oluşturur. | Transferler | |
| 7 | Transfer onayı | Hazırlanan şube değişikliği talebini onaylar veya reddeder. | Beşiktaş'a geçiş talebini onaylar. | Transferler → Onay | |
| 8 | Tahsilatları görme | Şubede alınan ödemelerin listesini ve toplamını görür. | "Bu ay ne kadar tahsil ettik?" sorusunun cevabını görür. | Tahsilatlar | |
| 9 | Tahsilat düzeltme ve iade | Yanlış girilen ödemeyi düzeltir, iadeyi kaydeder. | 2.000 yerine 20.000 yazılması gereken kaydı düzeltir. | Tahsilatlar → Düzelt, İade | ⚠ |
| 10 | Envanter | Şubedeki alet ve alanları girer. | Yeni gelen koşu bandını listeye ekler. | Envanter | |
| 11 | Çalışma saatleri | Açılış ve kapanış saatlerini, tatil günlerini girer. | Bayramda salonun kapalı olacağını girer. | Şube sayfası → Saatler | |
| 12 | Duyuru ve kampanya | Üyelerin uygulamada gördüğü duyuru ve kampanyaları yayınlar. | "Arkadaşını getir, %20 indirim" kampanyasını açar. | Şube sayfası → Duyurular | |
| 13 | Üyelik fiyatları | Paket fiyatlarını belirler. | Aylık üyeliği 2.000 TL'den 2.200 TL'ye çıkarır. | Şube sayfası → Fiyatlar | ⚠ |
| 14 | Grup dersi yönetimi | Herhangi bir grup dersini iptal eder, saatini değiştirir, başka hocaya verir. | Hocası hasta olan pilates dersini başka hocaya devreder. | Grup dersleri | |
| 15 | Şube raporları | Şubenin üye sayısını, yeni kayıtları ve gelirini görür. | "Bu ay kaç yeni üye geldi?" sorusunun cevabını görür. | Raporlar | |
| 16 | Antrenörlük | Üyelere hoca olarak atanabilir, onlara program yazar, kaldırdıkları ağırlıkları görür, beslenme hedefi girer, kendi grup dersini açar. | Kendisine atanan üyeye haftalık program hazırlar. | Üyelerim, Grup dersleri | |
| 17 | Dışa aktarma | Görebildiği listeleri Excel dosyası olarak bilgisayara indirir. | Ay sonunda tahsilat listesini muhasebeye göndermek için indirir. | Sayfalardaki "Dışa aktar" butonu | ⚠ |

Bu metinler `permission_catalog` kaydında tutulur (bölüm 6.1). Panel ve Hesabım sayfası metinleri buradan okur, böylece metin tek bir yerden güncellenir.

---

## 4. Sayfa yapısı ve navigasyon

Panel tek bir HTML sayfası olarak kalır ve build adımı gerektirmez. Sayfalar hash tabanlı yönlendirme ile ayrılır (`#/dashboard`, `#/personel` gibi). Böylece GitHub Pages'te yenileme ve derin bağlantı sorunsuz çalışır.

**Düzen:** Üst barda sırasıyla logo, **genel arama**, şube seçici, **bildirim zili**, kullanıcı adı, unvan rozeti, **Kullanıcı değiştir** ve çıkış bulunur. Sol menü kişinin seçili şubedeki yetkilerine göre oluşur. Mobil genişlikte menü çekmeceye dönüşür.

**Ortam şeridi:** Panel staging veya yerel ortama bağlıysa her sayfanın en üstünde, kapatılamayan, belirgin renkli bir şerit görünür: "TEST ORTAMI · Buradaki veriler gerçek değildir". Şeridin görünüp görünmeyeceği `config.json` içindeki ortam bilgisinden okunur. Canlı ortamda şerit yoktur. Tarayıcı sekmesinin başlığına da "[TEST]" ön eki eklenir.

**Genel arama:** Üst bardaki arama kutusu (kısayol `/`) üyeleri ad, telefon veya üye numarasıyla arar. Sonuçlar seçili şubenin kapsamıyla ve kişinin yetkisiyle sınırlıdır. Personel yönetimi yetkisi olan kişi aynı kutuda personel de arar. Bir sonuca tıklanınca ilgili detay sayfası açılır. Arama yetkisi olmayan kişiye (örneğin yalnızca Antrenörlük yetkisi olan Mehmet) arama yalnızca kendi atanmış üyelerini gösterir.

**Bildirim zili:** Panel içi bildirimleri gösterir. Bunlar yalnızca panelde görünür; e-posta veya telefon bildirimi gönderilmez. Örnekler:
- Onayınızı bekleyen transfer var (onay yetkisi olanlara).
- Yetkileriniz güncellendi.
- Antrenörü görevden alınan üyeler antrenörsüz kaldı (üye kaydı yetkisi olanlara).
- KVKK silme talebi geldi (owner'a).
- Devre açılmış ders var (Antrenörlük yetkisi olanlara).
Okunmamış sayısı zil üzerinde görünür. Bildirime tıklanınca ilgili sayfa açılır.

| Menü | Yol | Görünmesi için gereken | Aşama |
| --- | --- | --- | :-: |
| Dashboard | `#/dashboard` | Herkes (kartlar yetkiye göre değişir) | 1 |
| Hesabım | `#/hesabim` | Herkes | 1 |
| Personel | `#/personel` | Owner veya 1 / 2 numaralı yetki | 1 |
| Şubeler | `#/subeler` | Owner | 1 |
| Üyeler | `#/uyeler` | 3, 4 veya 5 numaralı yetki | 2 |
| Üyelerim | `#/uyelerim` | 16 · Antrenörlük | 2 |
| Tahsilatlar | `#/tahsilatlar` | 8 veya 9 numaralı yetki | 2 |
| Envanter | `#/envanter` | 10 · Envanter | 3 |
| Şube sayfası (saatler, duyuru, kampanya, fiyat) | `#/sube-icerik` | 11, 12 veya 13 numaralı yetki (her bölüm ayrıca kendi yetkisine bakar) | 3 |
| Grup dersleri | `#/dersler` | 14 veya 16 numaralı yetki | 4 |
| Transferler | `#/transferler` | 6 veya 7 numaralı yetki | 4 |
| Raporlar | `#/raporlar` | 15 numaralı yetki (kendi şubesi) veya owner (karşılaştırma) | 4 |
| Ayarlar → İşletme | `#/ayarlar` | Owner | 1 |
| Yardım | `#/yardim` | Herkes | 2 |

Owner'da 1–17 numaralı yetkilerin tamamı açık olduğu için tüm menüleri görür. Üyelerim menüsü de dahildir, ama yalnızca kendisine atanmış üyeleri listeler.

Kullanıcı yetkisi olmayan bir yolu açarsa dashboard'a yönlendirilir ve "Bu sayfaya erişiminiz yok" mesajı gösterilir.

**Ortak ekran durumları.** Her sayfa aşağıdaki durumları aynı bileşenlerle ve aynı metin tonuyla gösterir:

| Durum | Gösterim |
| --- | --- |
| Yükleniyor | İçerik yerinde iskelet kutular gösterilir. 10 saniyeyi geçerse "Hâlâ yükleniyor, bağlantınızı kontrol edin" notu eklenir. |
| Boş | Neden boş olduğu ve ilk adım söylenir. Örnek: "Bu şubede henüz üye yok. **Yeni üye kaydet**." |
| Hata | Ne olduğu sade dille ve **Tekrar dene** butonuyla gösterilir. Teknik hata kodu yalnızca "Ayrıntılar" altında yer alır. |
| Yetki yok (403) | "Bu işlem için yetkiniz yok. Yöneticinize başvurun." |
| Oturum bitti (401) | Giriş ekranına dönülür. Kaydedilmemiş form varsa önce uyarılır. |
| Sürüm çakışması (409) | "Bu kayıt siz düzenlerken başka biri tarafından değiştirildi." Güncel veri yüklenir, kullanıcının girdisi görünür kalır. |
| Bağlantı yok | Üstte sabit bir şerit çıkar: "İnternet bağlantısı yok. Kaydetme işlemleri bağlantı gelince yapılabilir." Kaydet butonları pasif olur. Panel çevrimdışı kayıt yapmaz. |
| İşlem sürüyor | Butonda dönen gösterge bulunur ve buton tekrar basılamaz. Aynı istek iki kez gönderilmez. |
| Başarılı | Kısa bir bildirim gösterilir. Örnek: "Üye kaydedildi." Bildirim birkaç saniye sonra kaybolur. |

**Yeni sürüm uyarısı:** GitHub Pages dosyaları önbellekte tutabilir. Panel açıkken yeni bir sürüm yayınlanırsa "Panelin yeni sürümü hazır. **Yenile**" bildirimi gösterilir. Sürüm bilgisi `config.json` veya ayrı bir `version.json` dosyasından okunur.

---

## 5. Sayfa ayrıntıları

### 5.1 Dashboard (1. aşamada iskelet, sonraki aşamalarda dolar)

Kartlar kişinin seçili şubedeki yetkilerine göre gösterilir. "Kim görür" sütunundaki numaralar bölüm 2.2'deki yetkilerdir. 1. aşamada yalnızca mevcut veriyle hesaplanabilen kartlar açılır, diğerleri ilgili özellik gelince eklenir.

| Kart | Kim görür | Aşama |
| --- | --- | :-: |
| Şubedeki aktif personel sayısı (unvana göre dağılım) | Owner, yetki 1 | 1 |
| Aktif ve süresi dolmuş üye sayısı | Owner, yetki 3 | 1 |
| Atanmış üye sayım ve program bekleyen üyeler | Yetki 16 | 1 |
| Son personel işlemleri (son 10) | Owner, yetki 2 | 1 |
| Şube özeti: her şubenin yöneticisi veya "Owner yönetiyor" etiketi, personel sayısı | Owner (yalnızca çok şubede) | 1 |
| **Kurulumu tamamla:** atlanan yönetici ve ekip adımları (kapatılabilir) | Owner (kurulum zorunlu kısmı bittikten sonra) | 1 |
| Owner'a düşen bekleyen onaylar (yöneticisiz şubelerden) | Owner | 2 |
| Bugünkü ve dönemlik tahsilat toplamı (tahsilat eksi iade) | Owner, yetki 8 | 2 |
| Aktivasyon bekleyen üyeler | Owner, yetki 3 | 2 |
| Bu hafta bitecek üyelikler, dondurmadaki üyeler | Owner, yetki 3 veya 5 | 2 |
| Envanter durumu ("Envanter hazırlanıyor" uyarısı) | Owner, yetki 10 | 3 |
| Onay bekleyen transferler | Owner, yetki 7 | 4 |
| Şube karşılaştırması (ana şube üye sayısı, yeni kayıt, gelir) | Owner ("Tüm şubeler" seçiliyken) | 4 |

Raporlama kuralı: işletme toplamında her üye bir kez sayılır. Ana şube üye sayısı, erişim hakkı olan üye sayısı ve ziyaret sayısı ayrı gösterilir.

### 5.2 Personel (1. aşama)

- **Liste:** ad, e-posta, seçili şubedeki unvan, yetki sayısı ("3 / 17"), diğer şubelerdeki görev sayısı ve durum (Aktif, Şifre değişimi bekliyor, Pasif). Ad ve e-postaya göre arama; unvana, yetkiye ve duruma göre filtre. "Yetki tablosu" görünümü bölüm 3.7'de anlatılır. Owner "Tüm şubeler" görünümünde her görevi şube sütunuyla görür.
- **Yeni personel:** bölüm 3.2'deki form.
- **Personel detayı:**
  - Görevler tablosu: şube, unvan, yetki sayısı, başlangıç, bitiş ve durum.
  - **Yetkiler** sekmesi (bölüm 3.7).
  - **Görev ekle:** mevcut bir personele başka bir şubede görev ve yetki verir.
  - **Görevden al:** bir görevi sona erdirir.
  - **Geçici şifre ata** ve **Hesabı devre dışı bırak** (yalnızca owner).
  - O kişiye ait işlem geçmişi.
- **İşlem geçmişi sekmesi:** bölüm 3.5.
- Kurallar:
  - Personel yönetimi yetkisi olan kişi owner'ı ve Şube yöneticisi unvanlı kişileri düzenleyemez.
  - Kimse kendi yetkisini değiştiremez.
  - Son owner'ın görevi kaldırılamaz.

### 5.3 Şubeler (1. aşama)

- Owner şube ekler: ad, adres, takvim bölgesi (varsayılan `Europe/Istanbul`), durum. İlk şubeler kurulum sihirbazında da eklenebilir (bölüm 3.6).
- Şube listesinde şu sütunlar bulunur: ad, durum, şube yöneticileri (yoksa "Owner yönetiyor"), personel sayısı, aktif üye sayısı.
- Şube detayında **Yönetici ata** ve **Yöneticiyi görevden al** işlemleri bulunur.
- **Pasife alma:** ürün belgesine göre aktif üyeler, personel görevleri ve gelecek rezervasyonlar için devir veya sonlandırma seçenekleri gösterilir. 1. aşamada yalnızca uyarı ve sayılar gösterilir; devir işlemleri ilgili özellikler gelince eklenir. Pasif şube yeni işlemlere kapanır, geçmiş kayıtlar okunabilir kalır.
- Şube detayında personel listesi, üye sayıları, envanter durumu (3. aşama) ve içerik özeti yer alır.
- Tek şubeli işletmede şube seçici gizlenir ve hiçbir akış ek şube seçimi istemez.

### 5.4 Hesabım (1. aşama)

Ad, e-posta, görevler ve her şubedeki yetkiler (salt okunur) ve **Şifre değiştir**. İlk girişte bu sayfanın zorunlu şifre bölümü açılır.

### 5.5 Üyeler (2. aşama, resepsiyon akışı)

Ürün belgesi bölüm 1, 3 ve 4 esas alınmıştır.

- **Liste ve arama:** ad, üye numarası, telefon. Durum rozetleri: Aktivasyon bekliyor, Aktif, Dondurulmuş, Askıda, Süresi dolmuş, İptal.
- **Yeni kayıt formu** (tek form, tek gönderim):
  - **Kişisel bilgiler:**
    - Zorunlu: ad, soyad, cep telefonu.
    - İsteğe bağlı: e-posta, doğum tarihi, cinsiyet, acil durum kişisi (ad ve telefon), kaynak üye numarası (eski sistemden gelenler için).
    - TC kimlik numarası, adres ve sağlık beyanı **toplanmaz**. Gerekirse KVKK değerlendirmesinden sonra eklenir.
  - **Ana şube.**
  - **Paket:** şubenin üyelik fiyatları listesinden seçilir (bölüm 5.9). Fiyatlar henüz tanımlı değilse paket adı serbest metin olarak girilir. Seçilen paketin adı ve o anki liste fiyatı kayda yazılır; sonradan fiyat değişse de bu kayıt değişmez. Paket seçimi tarihleri ve şube erişimini otomatik doldurmaz.
  - **KVKK aydınlatma onayı:** resepsiyon, üyeye aydınlatma metninin verildiğini işaretler. Bu işaret olmadan kayıt tamamlanmaz. Metnin hangi sürümünün verildiği de saklanır.
  - Üyelik başlangıç ve bitiş tarihi elle girilir. Paketten otomatik süre hesaplanmaz.
  - **Erişime açık şubeler** listeden açıkça seçilir. Yeni şube açılması seçimi genişletmez.
  - Tercih edilen antrenör isteğe bağlıdır. Listede yalnızca seçili şubelerde aktif görevli antrenörler çıkar.
  - **Tahsilat:** tutar, para birimi, işlem tarihi, ödeme şekli (nakit, kart, havale; yalnızca bilgi amaçlı). Liste fiyatı ile tahsil edilen tutar farklıysa fark gösterilir ve isteğe bağlı bir not alanı açılır (örneğin "kampanya indirimi"). Ödeme alınmadıysa boş bırakılır. Form iki kez gönderilse bile ikinci tahsilat oluşmaz (istek kimliği ile).
  - Kayıttan sonra **QR aktivasyon kodu oluştur** adımı gelir.
- **Üye detayı:**
  - Üyelik dönemi, şube hakları, geçici izinler, aktif antrenör, tahsilat geçmişi.
  - **Yenile:** yeni tarihler ve isteğe bağlı tahsilat. Eski döneme otomatik gün eklenmez.
  - **İptal:** iki seçenek, **Hemen iptal et** ve **Dönem sonunda bitir**. Panel seçilen seçeneği ve etkin bitiş zamanını gösterir.
  - **Dondur:** başlangıç ve bitiş tarihi elle girilir.
  - **Geçici şube erişimi:** hedef şube, başlangıç, bitiş.
  - **Antrenör ata veya değiştir:** önceki atama aynı işlemde sona erer. Üyenin en fazla bir aktif antrenörü olabilir.
  - **QR aktivasyon kodu:** kısa süreli, tek kullanımlık, ekranda QR ve elle girilebilen kısa kod. Telefon değişiminde yeniden üretilebilir; bu işlem üyeliği yenilemez.
  - **Transfer taslağı:** hedef ana şube, geçiş tarihi, eski şube hakkının korunması veya kaldırılması (4. aşama).
- **CSV/Excel aktarımı:** kaynak üye numarası, ad soyad, durum ve şube eşleştirilir. Tekrar aktarım üye çoğaltmaz ve panelde yapılmış yenileme veya iptali ezmez. Çakışmalar inceleme listesine düşer.
- **Mükerrer kayıt önleme ve birleştirme:**
  - Yeni kayıt formunda aynı telefon numarası veya aynı ad soyad ile doğum tarihi işletmede zaten varsa kaydetmeden önce uyarı gösterilir: "Bu kişi zaten kayıtlı olabilir: Ayşe Kaya · Kadıköy · Aktif". Görevli ya mevcut üyeyi açar ya da "Farklı kişi" diyerek devam eder.
  - Yine de oluşmuş mükerrer kayıtlar için **Üyeler → Olası mükerrerler** listesi bulunur. İki kayıt yan yana karşılaştırılır ve hangisinin ana kayıt olacağı seçilir.
  - Birleştirmede üyelik dönemleri, tahsilatlar, şube erişimleri, antrenör ataması ve işlem geçmişi ana kayda taşınır. Hiçbir tahsilat kaybolmaz veya iki kez sayılmaz.
  - İki kayıttan yalnızca biri uygulama hesabına bağlı olabilir. İkisi de bağlıysa birleştirme reddedilir ve owner'a yönlendirilir.
  - Birleştirme üye kaydı yetkisi (3) ister, geri alınamaz ve onay penceresi gösterir. İşlem geçmişine yazılır.
- **Üye detayı → Geçmiş** sekmesi bölüm 3.5'te anlatılır.

### 5.6 Üyelerim ve Program editörü (2. aşama, antrenör akışı)

Bugünkü paneldeki antrenör ekranı bu sayfaya taşınır ve genişletilir.

- Yalnızca **aktif atandığı** üyeler listelenir. Program durumu gösterilir: program yok, taslak, yayında, gelecekte başlayacak.
- **Program editörü:** başlangıç tarihi, haftalar, antrenman ve dinlenme günleri, katalogdan hareket arama (seçili şubeye uygunluk filtresi 3. aşamada gelir), set, tekrar veya süre, dinlenme, antrenör notu.
- Taslak kaydetme, yayın öncesi önizleme (etkilenen tarihler) ve yayın geçmişi.
- **Sürüm çakışması:** web ile telefon aynı eski sürümü düzenlerse ikinci yayın reddedilir ve en son sürüm yüklenir. Bugünkü `expected_version` ve `request_id` mantığı korunur.
- **Performans ve ölçüm:** gerçekleşen set, tekrar, ağırlık ve vücut ölçümleri. Kişisel program, kişisel notlar ve beslenme verisi **gösterilmez**.
- **Antrenör kodu üret:** seçili üye için kısa süreli, tek kullanımlık kod. Antrenör bu kodu üyenin telefonuna girer. Kod ekranda geri sayımla gösterilir.
- **Beslenme hedefi:** antrenör, aktif atandığı üye için günlük kalori, protein, karbonhidrat, yağ ve su hedefi girer. Ürün belgesi bölüm 1 ve 12'deki kurallar geçerlidir:
  - Antrenörün hedefi üyenin kendi hedefinden ayrı saklanır. Üye uygulamada hangisini takip edeceğini kendisi seçer. Yeni antrenör hedefi üyenin mevcut seçimini değiştirmez.
  - Panelde antrenör kendi girdiği hedefin geçmişini ve üyenin şu an **hangi hedefi takip ettiğini** (kendi hedefi veya antrenör hedefi) görür. Üyenin kendi hedef değerlerini, yemek günlüğünü ve su kayıtlarını **göremez**.
  - Atama sona erince antrenörün hedef yazma yetkisi kapanır. Önceki hedef kayıtları üyenin uygulamasında seçenek olarak kalır.
  - Hedef girildiğinde üyeye uygulama içi bildirim gider.

### 5.7 Tahsilatlar (2. aşama)

- Seçili şube ve tarih aralığına göre tahsilat listesi: üye, tutar, para birimi, tarih, kaydeden personel.
- **Düzeltme** ve **iade kaydı** yalnızca 9 numaralı yetkiye sahip kişi (kendi şubesinde) veya owner tarafından yapılır.
- Toplam, tahsilatlar eksi kayıtlı iadeler olarak hesaplanır. Düzeltme geçmişi saklanır.
- InfinityGym ödeme almaz ve kart verisi toplamaz. Bu sayfa yalnızca işletmenin aldığı ödemeyi kaydeder.

### 5.8 Envanter (3. aşama)

- Yol: **Şubeler → Şube seç → Ekipman ve alanlar**. Kısayol olarak `#/envanter` seçili şubeyi açar.
- Makine ve ekipman türü seçimi, isteğe bağlı adet, alan özellikleri (mat alanı, tavan yüksekliği, açık zemin, yürüyüş parkuru).
- Kaydetmeden önce uygun, eksik gereksinimli ve inceleme bekleyen hareket sayıları gösterilir. Şubeye özel hareket hariç tutma (gerekçeyle) yapılabilir.
- Başka şubeden envanter kopyalama önerilen bir ek işlevdir.
- Sürüm, son değiştiren kişi ve zaman gösterilir. Araya başka bir değişiklik girdiyse kayıt reddedilir ve güncel liste yüklenir.
- İlk kurulumda **Envanter hazırlanıyor** durumu gösterilir.

### 5.9 Şube sayfası içerikleri (3. aşama)

- **Çalışma saatleri:** haftalık saatler, tatiller, özel açılışlar, geçici kapanışlar (şube saat diliminde).
- **Antrenör listesi:** şubede aktif görevli ve üyelere gösterilecek antrenörler. İletişim bilgisinin görünürlüğü ayrıca seçilir.
- **Duyuru ve kampanya:** hedef şubeler, metin, görünürlük tarihleri, kampanya koşulları ve geçerli paketler. Süresi dolan içerik aktif listeden çıkar.
- **Üyelik fiyatları:** şube, paket, kapsam, süre, tutar, para birimi, geçerlilik tarihleri. Eski satışlarda işlem anındaki fiyat korunur.

### 5.10 Grup dersleri, transferler, raporlar (4. aşama)

- **Grup dersleri:**
  - Antrenör kendi görevli olduğu şubede ders oluşturur ve yayımlar (alan, gün, saat, kontenjan).
  - Grup dersi yönetimi yetkisi olan kişi dersi iptal eder, saatini değiştirir veya devreder. Saat değişirse eski rezervasyonlar iptal olur.
  - Antrenör dersini devre açar, aynı şubedeki başka bir antrenör yönetici onayı olmadan devralır. İlk geçerli devralma kazanır.
  - Bekleme listesi yoktur.
  - **Katılımcı listesi:** dersi veren antrenör ve grup dersi yönetimi yetkisi olan kişi, derse rezervasyon yapan üyelerin adlarını ve doluluğu ("12 / 15") görür. Liste ders başlayana kadar canlı güncellenmez; sayfa açıldığında veya yenilendiğinde güncellenir. Katılımcının telefonu yalnızca üye kaydı yetkisi olan kişiye görünür. Ders sonrasında katılım işaretleme ilk sürümde yoktur.
- **Transferler:** transfer hazırlama yetkisi olan kişi taslak hazırlar, transfer onayı yetkisi olan kişi veya owner onaylar. Değişiklik geçiş tarihinde uygulanır.
- **Raporlar:** şube raporları yetkisi olan kişi kendi şubesini görür. Owner tarih aralığı ve şubeleri seçerek karşılaştırma yapar. Ana şube aktif üye sayısı, yeni kayıt ve gelir yan yana gösterilir. Çok şubeli üyeler tekilleştirilir. Verisi eksik şube işaretlenir.

### 5.11 KVKK ve kişisel veri (2. aşama)

- **Aydınlatma metni:** işletme ayarlarında metnin güncel sürümü tutulur. Kayıt formunda verildiği işaretlenir (bölüm 5.5). Metin değiştiğinde yeni sürüm numarası alır, eski onaylar eski sürüme bağlı kalır.
- **Silme ve anonimleştirme talebi:**
  - Üye talebi uygulamadan veya resepsiyona sözlü olarak iletebilir. Resepsiyon sözlü talebi **Üye detayı → KVKK talebi** ile kaydeder.
  - Talepler owner'ın **Ayarlar → KVKK talepleri** listesine ve bildirim zillerine düşer. Talebi yalnızca owner sonuçlandırır.
  - Sonuçlandırmada üyenin kimlik ve iletişim bilgileri anonimleştirilir ("Silinmiş üye #1234"). Tahsilat kayıtları yasal saklama süresi boyunca tutar, tarih ve şube bilgisiyle kalır, kişiyle bağı kopar. Uygulama hesabı kapatılır.
  - Aktif üyeliği olan veya açık tahsilat düzeltmesi bulunan üye için önce üyeliğin sonlandırılması istenir.
  - Talep alındığı tarih, sonuçlandırma tarihi ve sonucu işlem geçmişine yazılır. Yasal cevap süresi (30 gün) panelde geri sayım olarak gösterilir.
- **Saklama süresi:** üyeliği bittikten sonra uzun süre gelmeyen üyelerin kişisel bilgilerinin ne zaman anonimleştirileceği işletme ayarlarında belirlenir. Süre dolan kayıtlar owner'a liste olarak sunulur; otomatik silme yapılmaz, owner onaylar.
- **Erişim sınırı:** kişisel bilgiler yalnızca işi gereği görmesi gereken yetkilere açıktır. Örneğin telefon numarası yalnızca üye kaydı yetkisi (3) olanlara görünür; yalnızca antrenörlük yetkisi olan kişi üyenin adını ve antrenmanla ilgili verilerini görür.
- **Dışa aktarma** kişisel veri içerdiği için ayrı ve hassas bir yetkidir (17). Her indirme işlem geçmişine yazılır.

### 5.12 İşletme ayarları (1. aşama)

Yalnızca owner erişir (`#/ayarlar`). Her değişiklik işlem geçmişine yazılır.

| Bölüm | Ayarlar | Varsayılan |
| --- | --- | --- |
| Marka | İşletme adı, logo (panelde ve üye uygulamasında görünür) | Infinity Gym |
| Bölge | Para birimi, varsayılan takvim bölgesi (yeni şubeler için) | TRY, `Europe/Istanbul` |
| Güvenlik | Ekran kilidi süresi, geçici şifrenin geçerlilik süresi | 10 dakika, 72 saat |
| Üyelik | Kayıt formunda zorunlu olacak isteğe bağlı alanlar (örneğin e-posta), mükerrer kontrolünde kullanılacak alanlar | Yalnızca telefon zorunlu |
| KVKK | Aydınlatma metni ve sürümü, pasif üye anonimleştirme süresi, KVKK talepleri listesi | Metin boş (kayıt öncesi doldurulmalı), süre owner kararı |
| Yetki şablonları | Unvan şablonlarının hangi yetkileri önceden işaretleyeceği (bölüm 2.3). Şablon değişikliği mevcut personeli etkilemez. | Bölüm 2.3 |

### 5.13 Dışa aktarma (2. aşama)

- Üyeler, Tahsilatlar, Raporlar ve İşlem geçmişi sayfalarında **Dışa aktar** butonu bulunur. Buton yalnızca 17 numaralı yetki ve o sayfayı görme yetkisi birlikte varsa görünür.
- Dosya ekranda görülen filtreyi (şube, tarih aralığı, durum) aynen kullanır. Kişinin göremediği şube veya sütun dosyaya girmez.
- Biçim: Excel (`.xlsx`) ve CSV. Türkçe karakterler ve tarih biçimi (gg.aa.yyyy) doğru görünmelidir. Tutarlar sayı olarak yazılır.
- İndirme öncesi uyarı gösterilir: "Bu dosya kişisel veri içeriyor. Yalnızca iş amacıyla kullanın ve paylaşmayın."
- Her indirme işlem geçmişine yazılır (kim, hangi liste, hangi filtre, kaç satır).
- Personelin kişisel programı, beslenme ve su kayıtları hiçbir dışa aktarmaya girmez.

### 5.14 Yardım ve ilk kullanım (2. aşama)

- **İlk giriş turu:** personel şifresini belirledikten sonra yetkilerine göre kısa bir tur görür (3–5 adım). Örnek: Ahmet'e yalnızca üst bar, Üyeler sayfası ve yeni kayıt butonu tanıtılır. Tur atlanabilir ve **Yardım** sayfasından tekrar başlatılabilir.
- **Yardım sayfası** (`#/yardim`): kişinin yetkilerine göre filtrelenmiş kısa nasıl yapılır kartları bulunur. Örnekler: "Yeni üye nasıl kaydedilir?", "Üyelik nasıl dondurulur?", "Yanlış tahsilat nasıl düzeltilir?". Her kartta adımlar ve ilgili sayfaya gitme butonu yer alır.
- **Alan ipuçları:** formlarda kafa karıştırabilecek alanların yanında (i) simgesi bulunur. Örnek: "Dönem sonunda bitir: Üye, bitiş tarihine kadar salona girmeye devam eder."
- Yardım metinleri sade Türkçe ile yazılır, teknik terim kullanılmaz.

### Kapsam dışı (web)

- Anlık salon yoğunluğu (turnike entegrasyonundan sonra).
- Fiziksel giriş doğrulama ekranı (TODO, ürün belgesi bölüm 3).
- Üyenin kişisel programı, beslenme ve su takibi (yalnızca mobil).

---

## 6. Backend gereksinimleri (1. aşama)

Şema ve yetki kuralları `InfinityGym/supabase/migrations/` altında tutulur. Bu belge yalnızca ihtiyacı tanımlar, uygulama kodunu içermez.

### 6.1 Veri modeli değişiklikleri

| Kayıt | Gerekli alanlar |
| --- | --- |
| `businesses` (yeni) | id, ad, durum |
| `branches` (genişler) | business_id, adres, takvim bölgesi, durum (aktif/pasif), oluşturma zamanı |
| `staff` (yeniden düzenlenir) | user_id, business_id, ad, e-posta, `must_change_password`, durum (aktif/devre dışı). Rol ve şube bu tablodan çıkar. |
| `staff_assignments` (yeni) | id, staff_id, branch_id (owner için boş, işletme geneli), unvan (`owner`, `branch_manager`, `receptionist`, `trainer`, `custom`), başlangıç, bitiş, atayan, sonlandıran. Unvan yetki vermez, yalnızca etikettir; tek istisna `owner`. |
| `assignment_permissions` (yeni) | assignment_id, yetki anahtarı (bölüm 2.2'deki 17 yetki), veren, zaman. Satır varsa yetki açıktır. |
| `permission_catalog` (yeni, sabit) | yetki anahtarı, grup, ad, "ne işe yarar" metni, örnek, açtığı ekranlar, hassas işareti, sıra. Panel kart metinlerini buradan okur (bölüm 3.8). |
| `audit_log` (yeni) | id, zaman, aktör, işletme, şube, işlem türü, hedef türü ve kimliği, önceki ve yeni değer (JSON), istek kimliği. Yalnızca ekleme yapılır; güncelleme ve silme hiçbir rol için açık değildir. Bölüm 3.5'teki tüm işlem türlerini kapsar. |
| `business_settings` (yeni) | business_id, logo, para birimi, varsayılan saat dilimi, kilit süresi, geçici şifre süresi, zorunlu üye alanları, KVKK metni ve sürümü, anonimleştirme süresi |
| `notifications` (yeni) | id, alıcı personel, tür, hedef, okundu zamanı, oluşturma zamanı |
| `members` (genişler, 2. aşama) | soyad, telefon, e-posta, doğum tarihi, cinsiyet, acil durum kişisi, KVKK onay sürümü ve zamanı, anonimleştirildi işareti |
| `kvkk_requests` (yeni, 2. aşama) | üye, kanal, alan personel, alınma zamanı, sonuç, sonuçlandıran, sonuçlanma zamanı |
| `trainer_nutrition_targets` (yeni, 2. aşama) | üye, antrenör, kalori, protein, karbonhidrat, yağ, su, geçerlilik başlangıcı. Üyenin kendi hedefleri ve takip seçimi mobil şemada ayrı tutulur. |

Mevcut `manager` kayıtları Şube yöneticisi unvanıyla ve şablondaki yetkilerle, `trainer` kayıtları Antrenör unvanıyla ve şablondaki yetkilerle taşınır. `demo-yonetici` hesabına ek olarak `owner` görevi verilir. Mevcut `members.trainer_id` ve program fonksiyonları geçiş boyunca çalışır durumda kalmalıdır, çünkü Android uygulaması bunlara bağlıdır.

### 6.2 Servis işlemleri

| İşlem | Tür | Kim çağırır | Not |
| --- | --- | --- | --- |
| `gym_staff_context` | RPC | Tüm personel | Ad, `must_change_password`, aktif görevler (şube adı, unvan, yetki listesi), owner olup olmadığı, işletme adı |
| `gym_dashboard(branch)` | RPC | Tüm personel | Yetkiye göre özet sayılar |
| `gym_staff_list(branch)` | RPC | Owner, yetki 1 | Şube filtresi sunucuda uygulanır |
| `gym_staff_detail(staff)` | RPC | Owner, yetki 1 | Görevler, yetkiler ve işlem geçmişi |
| `gym_add_assignment(staff, branch, title, permissions[], request_id)` | RPC | Owner, yetki 1 | Bölüm 2.4 kontrolleri ve audit |
| `gym_end_assignment(assignment, request_id)` | RPC | Owner, yetki 1 | Son owner koruması |
| `gym_branch_list` / `gym_save_branch` / `gym_set_branch_status` | RPC | Owner | Liste her şubenin yöneticilerini de döner. Pasife alma görevleri sonlandırır ve son aktif şubeyi korur. |
| `gym_permission_catalog` | RPC | Tüm personel | 17 yetkinin adı, grubu, açıklaması ve unvan şablonları |
| `gym_permission_matrix(branch)` | RPC | Owner | Seçili şubede kişi × yetki tablosu |
| `gym_set_staff_permissions(staff, branches[], permissions[], request_id)` | RPC | Owner | Seçilen görevlerin yetkilerini verilen listeye eşitler. Eklenen ve kaldırılan yetkileri audit'e yazar. Kendi yetkisini değiştirme isteğini reddeder. |
| `gym_private.has_permission(actor, branch, yetki)` | İç fonksiyon | Tüm RPC'ler | Sıra: değişmez kurallar, owner kontrolü (1–17 için her zaman açık), şubedeki aktif görev ve o görevin yetki satırı. Her korumalı RPC bunu çağırır. |
| `gym_search(branch, term)` | RPC | Tüm personel | Yetkiye göre üye (ve yetki 1 varsa personel) sonuçları; en fazla 20 sonuç |
| `gym_notifications` / `gym_mark_notifications_read` | RPC | Tüm personel | Bildirim zili |
| `gym_business_settings` / `gym_save_business_settings` | RPC | Okuma: tüm personel (yalnızca gerekli alanlar), yazma: owner | |
| `gym_member_history(member)` | RPC | Üye detayını görebilen | Üyeye ait audit kayıtları |
| `gym_duplicate_check` / `gym_merge_members` | RPC | Yetki 3 | 2. aşama |
| `gym_export(list, filters)` | RPC veya Edge Function | Yetki 17 + sayfa yetkisi | 2. aşama, audit'e yazar |
| `gym_kvkk_*` | RPC | Talep: yetki 3, sonuçlandırma: owner | 2. aşama |
| `gym_set_nutrition_target(member, values, request_id)` | RPC | Yetki 16 ve aktif atama | 2. aşama |
| `gym_setup_state` | RPC | Owner | Kurulumun durumu, veriden hesaplanır (işletme adı, aktif şube sayısı, şubelerde yönetici var mı, owner dışı personel var mı). Ayrı bir kayıt tutulmaz. |
| `gym_audit_log(branch, filtreler)` | RPC | Owner, yetki 2 | Sayfalı |
| `staff-create` | Edge Function | Owner, yetki 1 | Auth kullanıcısı, personel, görev, yetki ve audit kaydını tek işlemde yazar |
| `staff-reset-password` | Edge Function | Owner, yetki 1 | Geçici şifre, `must_change_password`, oturumları sonlandırma |
| `staff-disable` | Edge Function | Owner | Auth tarafında ban ve oturum iptali |
| Şifre değiştirme | Supabase Auth `updateUser` ile `gym_password_changed` | Personelin kendisi | `must_change_password` bayrağını kapatır |

**Genel kurallar** (ürün belgesi bölüm 9 ve 15.4):
- İstemcinin gönderdiği şube, yetki veya üye kimliği tek başına yetki kanıtı sayılmaz. Her işlemde aktif görev ve geçerlilik tarihi sunucuda kontrol edilir.
- Tablolar istemciye kapalı kalır. Erişim yalnızca `security definer` RPC'ler ve Edge Function'lar üzerinden olur.
- Service-role anahtarı yalnızca Edge Function ortamında bulunur ve web deposuna girmez.
- Yazma işlemleri `request_id` ile tekrar güvenlidir.
- Hata kodları ayrıştırılır: 401 oturum, 403 yetki, 409 sürüm veya çakışma, 422 doğrulama.

---

## 7. Teslim sırası

| Aşama | İçerik | Bitti sayılması için |
| --- | --- | --- |
| **0 · Düzeltme** | GitHub Pages göreli yolları, `index.html` içinde CSP ve referrer meta kuralları, test ortamı şeridi | Canlı adreste stil yükleniyor, giriş formu çalışıyor, test şeridi görünüyor, tarayıcı konsolunda CSP ihlali yok |
| **1 · Kimlik ve yetki** | Kişiye özel yetki modeli migration'ı, ekran kilidi ve kullanıcı değiştirme, işlem geçmişi altyapısı (tüm işlem türleri için), işletme ayarları, genel arama iskeleti, bildirim zili, ortak ekran durumları, yeni sürüm uyarısı, ilk owner, Edge Function'lar, giriş, zorunlu şifre değişimi, şube seçici, router ve menü iskeleti, Dashboard iskeleti, Personel, Şubeler, Hesabım | Bölüm 8.1'deki senaryoların tamamı geçiyor |
| **2 · Üye operasyonu** | Üyeler (kişisel bilgi alanları, paket, KVKK onayı, kayıt, tahsilat, QR, iptal, dondurma, yenileme, antrenör ataması, CSV, mükerrer kontrolü ve birleştirme, üye geçmişi), beslenme hedefi, KVKK talepleri, dışa aktarma, ilk giriş turu ve yardım sayfası, Üyelerim ve program editörü, Tahsilatlar, dashboard kartları | Ürün belgesi bölüm 12'deki üyelik, tahsilat ve antrenör senaryoları |
| **3 · Şube içerikleri** | Envanter, çalışma saatleri, antrenör listesi, duyuru, kampanya, fiyat | Ürün belgesi bölüm 12'deki şube özellikleri senaryoları |
| **4 · Şubeler arası** | Grup dersleri (katılımcı listesi dahil), transfer, geçici erişim, raporlar | İlgili kabul senaryoları |

---

## 8. Kabul senaryoları

### 8.1 Kimlik ve yetki (1. aşama)

1. `demo-yonetici` giriş yapar, owner olarak tüm şubeleri ve **Tüm şubeler** seçeneğini görür. Migration tekrar çalıştırıldığında ikinci bir owner veya işletme oluşmaz.
2. Owner, Kadıköy için Şube yöneticisi şablonuyla bir personel oluşturur. Yeni kişi geçici şifreyle girer, şifre belirlemeden hiçbir sayfayı açamaz. Şifreyi belirledikten sonra yalnızca Kadıköy'ü görür.
3. Kadıköy'de personel yönetimi yetkisi olan kişi Kadıköy'e Resepsiyon ve Antrenör şablonuyla personel ekleyebilir. Ataşehir'e ekleme isteği, Şube yöneticisi veya owner unvanı verme isteği ve kendisinde olmayan bir yetkiyi verme isteği reddedilir (arayüzde seçenek görünmez, doğrudan API isteği 403 döner).
4. Aynı kişinin Kadıköy'de personel yönetimi dahil 12, Ataşehir'de yalnızca Antrenörlük yetkisi vardır. Ataşehir seçiliyken Personel menüsü görünmez ve Kadıköy yetkisi Ataşehir'e taşınamaz.
5. Tek şubede görevli personel, istekteki şube kimliğini değiştirerek başka şubenin personel listesine erişemez.
6. Bir görev sona erdirildiğinde, o şubede açık kalmış formdan yapılan kayıt reddedilir.
7. Son owner görevden alınamaz.
8. Aktif görevi olmayan hesap giriş yapamaz ve anlamlı bir mesaj görür.
9. Aynı `staff-create` isteği iki kez gönderildiğinde tek hesap oluşur.
10. Her personel, görev ve yetki işlemi, işlemi yapanla birlikte işlem geçmişinde görünür. İşlem geçmişi yetkisi olan kişi başka şubenin kayıtlarını göremez.
11. Şube değiştirildiğinde kaydedilmemiş form için uyarı çıkar. Değişimden sonra önceki şubenin verisi ekranda kalmaz.
12. Geçici şifre atanan personelin açık oturumu kapanır.
13. Şubesi olmayan yeni bir işletmede owner girişten sonra kurulum sihirbazını görür. En az bir şube eklemeden Dashboard'a geçemez. Şubeyi ekleyip yönetici ve ekip adımlarını atladığında Dashboard açılır ve "Kurulumu tamamla" kartı görünür. Sihirbazı şube eklemeden bırakıp tekrar girdiğinde yeniden sihirbazı görür.
14. Tek şubeli işletmede owner şube yöneticisi atamadan resepsiyon ve antrenör ekler, tahsilat düzeltir ve transfer onaylar. Şube seçici görünmez ve "yönetici yok" uyarısı çıkmaz.
15. Owner ikinci şubeyi ekler. Mevcut üyeler ve görevler ilk şubede kalır, şube seçici görünür olur. Owner yeni şubeye yönetici atar. Bu yönetici yalnızca yeni şubeyi görür.
16. Transfer onayı yetkisi olan kimsenin bulunmadığı şubede hazırlanan transfer taslağı owner'ın onay listesine düşer. Başka bir şubenin personeli bu taslağı göremez.
17. Owner'ın tüm şubelerde Üyelerim menüsü görünür. Kendisine atanmış üyesi yoksa liste boştur. Owner'a bir üye antrenör olarak atandığında yalnızca o üyenin performansını görür; atanmamış başka bir üyenin performansı owner'a da gösterilmez.
18. Pasife alınan şubedeki görevler sona erer. Başka şubede görevi olan personel çalışmaya devam eder. İşletmenin son aktif şubesi pasife alınamaz.
19. Owner Ayşe'ye **Tümünü seç** ile 17 yetki, Ahmet'e 3 yetki (Üye kaydı, Üyelik iptali, Dondurma), Mehmet'e 1 yetki (Antrenörlük) verir. Ayşe tüm menüleri, Ahmet yalnızca Üyeler'i, Mehmet yalnızca Üyelerim'i görür. Hepsi Dashboard ve Hesabım'ı görür.
20. Ahmet doğrudan API ile tahsilat listesi veya transfer onayı isterse 403 alır. Mehmet üye kaydı isterse 403 alır.
21. Ayşe 17 yetkiye sahip olsa da şube açamaz, kimseye yetki veremez ve yetki ekranını düzenleyemez. Kendi yetkisini değiştirme isteği reddedilir.
22. Owner, Ahmet'in Üyelik iptali yetkisini kaldırır. Ahmet'in açık kalmış iptal formundan yapılan kayıt reddedilir. İşlem geçmişinde "Buğra · Ahmet · Kadıköy · Kaldırılan: Üyelik iptali" görünür.
23. Ahmet Kadıköy'de 3, Ataşehir'de 1 yetkiye sahiptir. Şube değiştirdiğinde menüsü ilgili şubenin yetkilerine göre değişir. "Tüm şubelerinde aynı" açılıp kaydedildiğinde iki şubede aynı yetkiler olur.
24. Aynı şubedeki iki Şube yöneticisi unvanlı kişiye farklı yetkiler verilir. Her biri yalnızca kendi yetkilerini kullanabilir.
25. Personel yönetimi yetkisi olan Ayşe yeni bir resepsiyon görevlisi ekler. Şablon kutuları işaretli gelir ve Ayşe bunları değiştiremez. Yeni kişinin yetkilerini sonradan yalnızca owner değiştirebilir.
26. Hiçbir yetki kombinasyonu personele üyenin kişisel programını, notlarını veya beslenme kaydını göstermez. Antrenörlük yetkisi olan kişi atanmamış bir üyenin performansını göremez.
27. Owner Ahmet'in yetki ekranında Üyelik iptali kutusunu işaretler. Onay penceresi çıkar ve sağdaki önizlemede "Yapabilecekleri" listesine "Üyelik iptali" anında eklenir.
28. Owner 9'u açıp 8'i kapalı bırakır. "Tahsilat listesini göremeyecek" ipucu görünür, ama kayıt engellenmez.
29. Ahmet Hesabım → Yetkilerim bölümünde 3 yetkisini kart açıklamalarıyla görür. Üye detayında iptal butonu yerine "Üyelik iptali yetkiniz yok" notu bulunur (yetki kapalıyken).
30. Owner yetki değiştirdikten sonra Ahmet bir sonraki sayfa yüklemesinde "Yetkileriniz güncellendi" bilgisini bir kez görür.
31. Ahmet resepsiyon bilgisayarında açık bir üye detayı bırakıp gider. 10 dakika sonra ekran kilitlenir ve üye bilgisi görünmez. Mehmet **Başka kullanıcıyla giriş** ile girer; Ahmet'in oturumu kapanır ve Ahmet'in açık formu Mehmet'e görünmez.
32. Ahmet bir üyenin üyeliğini iptal eder. Üye detayının **Geçmiş** sekmesinde ve İşlem geçmişinde "Ahmet Y. · Üyelik iptal edildi (dönem sonunda)" kaydı görünür. Bu kaydı hiç kimse, owner dahil, düzenleyemez veya silemez.
33. Tahsilat 2.000 TL'den 20.000 TL'ye düzeltilir. İşlem geçmişinde eski ve yeni tutar, düzelten kişi ve zaman görünür.
34. Panel staging'e bağlıyken her sayfada "TEST ORTAMI" şeridi görünür. Canlı yapılandırmada şerit görünmez.
35. Canlı Pages sitesinde CSP meta kuralı etkindir. Yapılandırılmış Supabase adresi dışındaki bir adrese yapılan istek tarayıcı tarafından engellenir.
36. Owner işletme ayarlarından kilit süresini 5 dakikaya indirir. Değişiklik tüm personel için bir sonraki sayfa yüklemesinde geçerli olur ve işlem geçmişine yazılır.
37. Üst bardaki arama "0532" yazıldığında seçili şubedeki eşleşen üyeleri listeler. Yalnızca Antrenörlük yetkisi olan Mehmet aynı aramada yalnızca kendi atanmış üyelerini görür.
38. Owner'ın onayını bekleyen transfer oluşunca owner'ın bildirim zilinde okunmamış sayısı artar. Bildirime tıklanınca transfer açılır.
39. İnternet bağlantısı kesildiğinde üstte "İnternet bağlantısı yok" şeridi çıkar ve Kaydet butonları pasif olur. Bağlantı gelince şerit kaybolur.

### 8.2 Üye işlemleri ve veri (2. aşama)

1. Resepsiyon telefonu kayıtlı bir üyeyle aynı telefonla yeni kayıt açmaya çalışır. "Bu kişi zaten kayıtlı olabilir" uyarısı mevcut üyeyi gösterir.
2. İki mükerrer kayıt birleştirilir. Her iki kaydın tahsilatları ana kayıtta bir kez görünür, toplam değişmez. İkisi de uygulama hesabına bağlıysa birleştirme reddedilir.
3. Kayıt formunda KVKK aydınlatma işareti olmadan kayıt tamamlanmaz. Kaydedilen üyede onaylanan metin sürümü görünür.
4. Paket listeden seçilip 2.000 TL liste fiyatına karşılık 1.600 TL tahsil edilir. Form farkı gösterir, not girilir. Sonradan paket fiyatı 2.200 TL yapılsa da bu kayıtta 2.000 TL liste fiyatı ve 1.600 TL tahsilat kalır.
5. Antrenör, atandığı üyeye 2.200 kcal hedefi girer. Üyenin takip ettiği hedef değişmez, üyeye bildirim gider. Antrenör üyenin kendi hedef değerlerini ve yemek günlüğünü göremez. Atama bitince antrenörün hedef girme isteği reddedilir.
6. Dışa aktarma yetkisi olmayan personel Tahsilatlar sayfasında Dışa aktar butonunu görmez. Yetkisi olan kişi yalnızca kendi şubesinin tahsilatlarını indirir ve indirme işlem geçmişine yazılır.
7. Resepsiyon sözlü KVKK silme talebini kaydeder. Talep owner'ın listesine ve bildirim ziline düşer. Owner sonuçlandırınca üyenin adı ve iletişim bilgisi anonimleşir, tahsilat tutarları raporlarda kalır.
8. Yeni başlayan resepsiyon görevlisi ilk girişte yalnızca kendi yetkilerine uygun tanıtım turunu görür. Yardım sayfasında yalnızca yetkisi olan işlemlerin kartları listelenir.
9. Hoca, dersine yazılan üyelerin listesini ve "12 / 15" doluluğu görür. Yalnızca Antrenörlük yetkisi olan hoca katılımcıların telefon numarasını göremez.

### 8.3 Sonraki aşamalar


Ürün belgesi bölüm 12'deki şu senaryolar web panelinde doğrulanır: tahsilat (20.000 TL), hemen iptal ve dönem sonunda iptal, dondurma, şube erişimi seçimi, geçici erişim, transfer, antrenör ataması ve değişimi, envanter, grup dersi, devir, raporlama. Mobil uygulamaya ait senaryolar bu depoda doğrulanmaz.

---

## 9. Açık kararlar

| Karar | Öneri |
| --- | --- |
| **Yetki listesi (17 madde, bölüm 2.2)** | **Onay bekliyor.** Birleştirilmesi, bölünmesi veya eklenmesi gereken yetki var mı? Örneğin "Tahsilat girişi" üye kaydından ayrılsın mı, "QR kodu" ayrı bir yetki olsun mu? |
| Unvan şablonlarındaki varsayılan yetkiler (bölüm 2.3) | Ürün belgesindeki dağılımla başlansın, owner kişiye göre değiştirsin. |
| Çok şubeli işletmede yöneticisiz şubeye izin verilsin mi? | Evet, owner yönetir. Yalnızca bilgi etiketi gösterilsin, engel konmasın. |
| Birden fazla owner olabilir mi? | Evet (ortaklar için). Owner atamayı yalnızca owner yapabilsin, son owner kaldırılamasın. |
| Aynı e-posta hem üye hem personel olabilir mi? | İlk sürümde hayır, ayrı hesap kullanılsın. Ürün belgesi bu konuda bir şey söylemiyor. |
| Geçici şifrenin geçerlilik süresi | 72 saat. Süre dolarsa yönetici yeniden atar. |
| Görevden alınan antrenörün aktif üye atamaları | Atamalar otomatik sona ersin ve resepsiyona "antrenörsüz kalan üyeler" listesi gösterilsin. |
| Yetki modeli | **Karar verildi:** yetki kişiye ve şubeye verilir, owner belirler (bölüm 2 ve 3.7). Fiyat, kampanya ve rapor yetkileri hiçbir şablonda varsayılan olarak açık değildir. |
| Owner dışında birinin yetki verebilmesi | İlk sürümde yalnızca owner yetki verir. Ayşe gibi "tam yetkili" birinin de yetki verebilmesi istenirse owner yapılır. |
| Panelde dil | Yalnızca Türkçe. Çoklu dil sonraki aşamaya kalsın. |
| Owner hesabı için iki adımlı doğrulama | **Karar verildi:** ilk sürümde yok. Ekran kilidi ve kullanıcı değiştirme ile ortak bilgisayar riski azaltılır. |
| Ekran kilidi varsayılan süresi | 10 dakika. Owner işletme ayarlarından değiştirir. |
| Üye kayıt formunda zorunlu alanlar | Ad, soyad, cep telefonu. TC kimlik no, adres ve sağlık beyanı toplanmasın. |
| Antrenör beslenme hedefini telefondan da girebilsin mi? | Web panelinde var. Üyenin telefonundaki sınırlı antrenör oturumuna eklenmesi mobil kapsamında ayrıca değerlendirilsin. |
| Pasif üye verisinin anonimleştirme süresi | Hukuki danışmanlıkla belirlensin. Panel süreyi ayardan okur, otomatik silmez, owner onaylar. |
| Tahsilat kayıtlarının yasal saklama süresi | Muhasebe ve hukuk danışmanıyla netleştirilsin. Bu süre içinde tahsilat tutarı silinmez, yalnızca kişiyle bağı kopar. |
| Staging ve üretim ayrımı | Pages şu an staging'e bağlı. Üretim için ayrı bir dağıtım hedefi ve gizli değerler belirlenmeli. |
| **Aşama 1 uygulamasından çıkan konular** | Ayrıntıları `Web-Panel-Gorevler.md` bölüm 8'de ve `API-Sozlesmesi.md` AS-21–AS-28'de. Öne çıkanlar: owner'ın program yayımlayabilmesi (AS-21), şube özeti kartı için yönetici adı ve personel sayısı (AS-22), yalnızca işlem geçmişi yetkisi olanın filtresi (AS-23), owner dışı personele şube salt görüntüleme (AS-24), logo gösterimi ve CSP (AS-27). |
| İşlem geçmişi menüsünün yeri | GB 3.5 "Personel → İşlem geçmişi" der; şimdilik sol menüde ayrı satır. Personel sayfasına sekme olarak taşınırsa menü satırı kalkar. Owner kararı. |
