# Infinity Gym Web Paneli · Görev Listesi

**Tarih** 12 Aralık 2026
**Gereksinim belgesi** [`docs/Web-Panel-Gereksinimleri.md`](Web-Panel-Gereksinimleri.md) (bu belgede "GB")
**Ürün belgesi** `InfinityGym/docs/InfinityGym-Urun-ve-Teknik-Gereksinimler.md` (bu belgede "ÜB")

Bu belge, gereksinim belgesindeki işi farklı agent'ların sırayla veya paralel alabileceği görevlere böler. Her görev tek başına okunabilecek şekilde yazılmıştır. Görevi alan agent önce **bölüm 1'deki ortak kuralları**, sonra görevin "Okunacaklar" satırındaki GB bölümlerini okur.

---

## 1. Tüm görevler için ortak kurallar

### 1.1 Depolar

| Kısa ad | Yol | İçerik |
| --- | --- | --- |
| **WEB** | `/Users/tcbutopal/PersonalProject/infinitygym-web` | Statik panel: HTML, CSS ve JS. Build adımı yok. GitHub Pages'e `main` push'u ile yayınlanır. |
| **API** | `/Users/tcbutopal/PersonalProject/InfinityGym/supabase` | Supabase migration'ları (`migrations/`), Edge Function'lar (`functions/`) ve seed dosyaları. Bu klasör Android deposunun içindedir. |

### 1.2 Değişmez kurallar

1. **Supabase'e yalnızca MCP üzerinden ve aşağıdaki kurallarla dokunulur.**
   - **Hedef:** Supabase MCP, Android projesindeki `.mcp.json` ile aynı **staging/test projesine** (`pebuwvjnkwtufliepzlw`) bağlıdır. Bu proje test ortamıdır, üretim verisi içermez. Yine de Android demosu ve demo hesapları (`demo-yonetici`, Deniz, Aylin) aynı veritabanını kullanır. Bu yüzden her oturumda ilk iş MCP'nin bu projeye bağlı olduğunu doğrulamaktır. Proje kimliği `wwdhvoxpsziumwcazjup` veya `gfomkcmoobtuewhqfazg` ise **hiçbir şey yapılmaz**.
   - **Serbest (onay gerekmez):** okuma sorguları, **yeni** tablo, fonksiyon, index ve Edge Function ekleyen migration'lar. Yalnızca eklemek, mevcut hiçbir nesneyi değiştirmez.
   - **Önce sorulur (proje sahibinin açık onayı):** mevcut tabloya kolon ekleme veya silme, mevcut veriyi taşıma veya değiştirme, mevcut fonksiyonu (özellikle Android'in kullandığı `gym_*member*` ve program fonksiyonlarını) yeniden tanımlama, bir tablo veya kolonu silme, RLS veya izin değiştirme, Auth ayarı değiştirme ve service-role gibi secret'ları girme. Bu adımlarda agent uygulamaz; migration dosyasını, ne yapacağını ve geri alma yolunu yazıp durur.
   - **Yedek (Supabase free plan):** Projede otomatik yedek ve zamana göre geri dönüş yoktur. Bu yüzden onay gerektiren her migration'dan önce agent, MCP ile `gym_private` şemasındaki tabloların bir kopyasını `gym_backup_<yyyymmdd_hhmm>` adlı yeni bir şemaya alır (`create table ... as select`). Bu işlem yalnızca ekleme yaptığı için onay gerektirmez. Kopya alındığını ve satır sayılarının kaynakla eşleştiğini PR'a yazar. `auth` şemasındaki kullanıcılar kopyalanmaz (parola özetleri içerir); personel ve üye kayıtları Auth kimliklerine bağlı kaldığı için hesaplara dokunulmaz. Geri alma gerekirse kopyadan geri yüklenir. Bu kopya aynı veritabanında durduğu için proje silinirse veya bozulursa korumaz; demo verisinin büyük kısmı zaten `demo_seed.sql` ile yeniden üretilebilir. Eski yedek şemalar proje sahibinin onayıyla silinir, agent silmez.
   - **Her zaman:** her uygulanan migration'dan önce bağlı projenin doğrulandığı ve (onay gerektiriyorsa) yukarıdaki yedeğin alındığı PR'a yazılır. Her uygulanan migration, adıyla ve uygulama zamanıyla PR açıklamasına yazılır. Migration dosyası repoya **uygulamadan önce** commit'lenir; MCP'ye elle yazılmış, repoda karşılığı olmayan SQL uygulanmaz.
   - **Test verisi:** testler için oluşturulan sentetik kayıtlar, Android demo verisiyle karışmasın diye sabit bir önek taşır (`test-`) ve görevin sonunda temizlenir. Demo hesaplarına ve demo kayıtlarına dokunulmaz.
2. **`main` dalına doğrudan push yapılmaz.** WEB'de `main` push'u canlı siteyi günceller. Her görev kendi dalında çalışır (`task/<görev-id>-kisa-ad`) ve PR açar.
3. **Kaynak ortamlara dokunulmaz.** GymSharkAI ve eski Supabase projeleri (`wwdhvoxpsziumwcazjup`, `gfomkcmoobtuewhqfazg`) kullanılmaz (ÜB bölüm 15).
4. **Android uyumluluğu korunur.** Android uygulaması şu RPC'leri kullanıyor: `gym_member_home`, `gym_follow_program`, `gym_save_performance`, `gym_member_catalog`, `gym_create_member_program` ve diğer `gym_*member*` fonksiyonları. API görevleri bunların imzasını ve davranışını bozamaz. Bozulması gerekiyorsa görev durur ve proje sahibine sorulur.
5. **WEB'de build aracı yok.** Saf ES modülleri ve düz CSS kullanılır. npm bağımlılığı eklenmez. Dış kütüphane gerekiyorsa sabit sürümlü bir CDN adresinden yüklenir ve CSP'ye eklenir. Bu da PR açıklamasında gerekçelendirilir.
6. **Sırlar repoya girmez.** Service-role anahtarı yalnızca Edge Function ortam değişkeninde bulunur. WEB'de yalnızca `sb_publishable_` anahtarı kullanılır.
7. **Yetki sunucuda kontrol edilir.** İstemcideki yetki listesi yalnızca arayüzü şekillendirir. Her yazma RPC'si `gym_private.has_permission` ile kontrol yapar ve `gym_private.audit` ile kayıt düşer (bu iki fonksiyon B1.2'de yazılır).
8. **Arayüz dili Türkçedir.** Metinler sade yazılır ve teknik terim içermez (GB bölüm 3.8).
9. **Kişisel veri sınırı.** Üyenin kişisel programı, kişisel notları, yemek günlüğü ve su kayıtları hiçbir panel yanıtına, ekranına veya dışa aktarmasına girmez.

### 1.3 Görev bitirme tanımı

Bir görev aşağıdakiler sağlanınca bitmiş sayılır:
- Görevin "Bitti sayılması için" maddelerinin hepsi sağlanmıştır.
- API görevlerinde migration'lar staging'e kural 1'e uygun şekilde uygulanmış ve hatasız çalışmıştır. Migration dosyası repodaki hâliyle uygulanan sürümle aynıdır. Yetki testleri geçer: hem izin verilen hem reddedilen örnekler.
- WEB görevlerinde sayfa 360 px ve 1280 px genişlikte, açık ve koyu temada kontrol edilmiştir. Klavyeyle kullanılabilir. Tarayıcı konsolunda hata veya CSP ihlali yoktur.
- PR açıklamasında şunlar yer alır: görev kimliği, karşılanan GB kabul senaryosu numaraları, yapılmayan ve bir sonraki göreve bırakılan konular.
- Bölüm 2'deki durum tablosu güncellenmiştir.

### 1.4 Paralel çalışma ve çakışmaların önlenmesi

- **API:** her görev **kendi migration dosyasını** yazar. Dosya adındaki zaman damgası görev sırasına göre verilir (örneğin B1.1 → `20261213100000_...`, B1.2 → `20261213110000_...`). Başka bir görevin migration dosyası düzenlenmez; değişiklik gerekiyorsa yeni bir migration yazılır.
- **WEB:** W1.1 ortak iskeleti ve klasör düzenini kurar. Sonraki her sayfa görevi yalnızca kendi `js/pages/<sayfa>.js` dosyasına yazar ve `js/routes.js` dosyasına bir satır ekler. Ortak bileşenlerde (`js/ui/`) değişiklik gerekiyorsa küçük ve geriye uyumlu tutulur ve PR'da belirtilir.
- **Sözleşme önce gelir:** WEB ve API aynı anda ilerleyebilsin diye RPC giriş ve çıkış biçimleri C1 görevinde `docs/API-Sozlesmesi.md` dosyasına yazılır. WEB görevleri backend hazır olana kadar bu sözleşmeye uygun sahte veriyle (`js/api/mock.js`) çalışır. Sözleşmede değişiklik gerekirse önce bu dosya güncellenir, sonra kod yazılır.

---

## 2. Durum tablosu ve sıra

Durum değerleri: ⬜ bekliyor · 🟦 sürüyor · ✅ bitti · ⛔ engellendi. "Onay" sütununda 👤 işareti olan görevler proje sahibinin onayını gerektirir. B ile başlayan görevlerde bu onay, mevcut tablo veya fonksiyonu değiştiren migration'ın uygulanmasından önce alınır (bölüm 1.2, kural 1).

| Kimlik | Görev | Depo | Bağımlı olduğu | Onay | Durum |
| --- | --- | --- | --- | :-: | :-: |
| **Aşama 0** |  |  |  |  |  |
| T0.1 | Pages yolları, CSP, test şeridi | WEB | – | | 🟦 |
| **Aşama 1 · Kimlik ve yetki** |  |  |  |  |  |
| C1 | API sözleşmesi (1. aşama) | WEB (belge) | – | | 🟦 |
| B1.1 | Şema: işletme, şube, personel, görev, yetki, audit, ayarlar | API | C1 | 👤 | ⬜ |
| B1.2 | Yetki çekirdeği ve mevcut RPC'lerin uyarlanması | API | B1.1 | 👤 | ⬜ |
| B1.3 | Personel ve yetki RPC'leri | API | B1.2 | | ⬜ |
| B1.4 | Şube, kurulum, ayar, dashboard, bildirim, arama RPC'leri | API | B1.2 | | ⬜ |
| B1.5 | Edge Function'lar: personel oluşturma, şifre, devre dışı | API | B1.3 | | ⬜ |
| B1.6 | Aşama 1 backend yetki testleri | API | B1.3, B1.4, B1.5 | | ⬜ |
| W1.1 | Panel iskeleti: router, düzen, ortak bileşenler, sahte API | WEB | T0.1, C1 | | ✅ |
| W1.2 | Giriş, oturum, şifre belirleme, şube seçici, ekran kilidi | WEB | W1.1 | | 🟦 |
| W1.3 | Personel sayfası | WEB | W1.2 | | 🟦 sahte API (?mock=1) ile 1280/360 px, açık/koyu doğrulandı; gerçek Supabase / staff-create / gizli erişim doğrulanamadı |
| W1.4 | Yetki ekranı ve Hesabım → Yetkilerim | WEB | W1.3 | | ⬜ |
| W1.5 | Şubeler, kurulum sihirbazı, işletme ayarları | WEB | W1.2 | | 🟦 kod tamam, sahte API ile doğrulandı; gerçek Supabase, açık/koyu x 1280/360 tam matris ve bazı uç testler (kaydedilmemiş form uyarısı, şube formunda alan adı biçimli 422) yapılmadı |
| W1.6 | Dashboard, bildirim zili, genel arama, işlem geçmişi, Hesabım | WEB | W1.2 | | 🟦 (sahte API ile doğrulandı; gerçek Supabase ve B1.4 uçları doğrulanamadı) |
| W1.7 | Mevcut antrenör ekranını yeni iskelete taşıma | WEB | W1.2 | | 🟦 |
| D1 | Aşama 1 yayın kontrolü | API + WEB | B1.6, W1.3–W1.7 | 👤 | ⬜ |
| Q1 | Aşama 1 uçtan uca doğrulama | – | D1 | | ⬜ |
| **Aşama 2 · Üye operasyonu** |  |  |  |  |  |
| C2 | API sözleşmesi (2. aşama) | WEB (belge) | Q1 | | ⬜ |
| B2.1 | Üye, üyelik dönemi, şube erişimi şeması | API | C2 | 👤 | ⬜ |
| B2.2 | Tahsilat şeması ve RPC'leri | API | B2.1 | | ⬜ |
| B2.3 | Üyelik işlemleri RPC'leri ve QR aktivasyon kodu | API | B2.1, B2.2 | | ⬜ |
| B2.4 | Mükerrer kontrolü, birleştirme, CSV aktarımı | API | B2.3 | | ⬜ |
| B2.5 | Antrenör: program durumu, antrenör kodu, beslenme hedefi | API | B2.1 | 👤 | ⬜ |
| B2.6 | KVKK talepleri, dışa aktarma, üye geçmişi | API | B2.3 | | ⬜ |
| W2.1 | Üyeler listesi ve üye detayı | WEB | C2 | | ⬜ |
| W2.2 | Yeni üye kayıt formu | WEB | W2.1 | | ⬜ |
| W2.3 | Üyelik işlemleri (yenile, iptal, dondur, geçici erişim, antrenör) | WEB | W2.1 | | ⬜ |
| W2.4 | Tahsilatlar sayfası | WEB | C2 | | ⬜ |
| W2.5 | CSV aktarımı ve mükerrer birleştirme ekranları | WEB | W2.1 | | ⬜ |
| W2.6 | Üyelerim, program editörü, antrenör kodu, beslenme hedefi | WEB | W1.7, C2 | | ⬜ |
| W2.7 | KVKK talepleri ve dışa aktarma | WEB | W2.1, W2.4 | | ⬜ |
| W2.8 | Yardım sayfası ve ilk giriş turu | WEB | W2.1–W2.6 | | ⬜ |
| W2.9 | Dashboard 2. aşama kartları | WEB | W2.1, W2.4 | | ⬜ |
| D2 | Aşama 2 yayın kontrolü | API + WEB | tüm B2, W2 | 👤 | ⬜ |
| Q2 | Aşama 2 uçtan uca doğrulama | – | D2 | | ⬜ |
| **Aşama 3 · Şube içerikleri** |  |  |  |  |  |
| B3.1 | Envanter ve hareket uygunluğu | API | Q2 | | ⬜ |
| B3.2 | Çalışma saatleri, duyuru, kampanya, fiyat | API | Q2 | | ⬜ |
| W3.1 | Envanter sayfası | WEB | B3.1 sözleşmesi | | ⬜ |
| W3.2 | Şube sayfası ve paket listesinin kayıt formuna bağlanması | WEB | B3.2 sözleşmesi | | ⬜ |
| D3 / Q3 | Staging ve doğrulama | – | hepsi | 👤 | ⬜ |
| **Aşama 4 · Şubeler arası** |  |  |  |  |  |
| B4.1 | Grup dersleri ve rezervasyon | API | Q3 | 👤 | ⬜ |
| B4.2 | Transfer ve geçici erişim zamanlaması | API | Q3 | | ⬜ |
| B4.3 | Raporlar ve şube karşılaştırması | API | Q3 | | ⬜ |
| W4.1 | Grup dersleri sayfası | WEB | B4.1 sözleşmesi | | ⬜ |
| W4.2 | Transferler sayfası | WEB | B4.2 sözleşmesi | | ⬜ |
| W4.3 | Raporlar sayfası | WEB | B4.3 sözleşmesi | | ⬜ |
| D4 / Q4 | Staging ve doğrulama | – | hepsi | 👤 | ⬜ |

### Paralel çalışma haritası (aşama 1)

```
T0.1 ─┐
C1 ───┼──► W1.1 ──► W1.2 ──┬──► W1.3 ──► W1.4
      │                    ├──► W1.5
      │                    ├──► W1.6
      │                    └──► W1.7
      └──► B1.1 ──► B1.2 ──┬──► B1.3 ──► B1.5 ──┐
                           └──► B1.4 ───────────┴──► B1.6
                                                       │
                           (W1.3–W1.7 + B1.6) ──► D1 👤 ──► Q1
```

- T0.1 ve C1 aynı anda başlayabilir.
- C1 bittikten sonra WEB ve API kolları birbirini beklemeden ilerler.
- W1.3, W1.5, W1.6 ve W1.7 dört farklı agent tarafından paralel yapılabilir.
- B1.3 ile B1.4 de paralel yapılabilir.

---

## 3. Aşama 0

### T0.1 · Pages yolları, CSP ve test ortamı şeridi

| | |
| --- | --- |
| **Depo** | WEB |
| **Bağımlılık** | Yok |
| **Okunacaklar** | GB bölüm 1 (Mevcut durum), bölüm 4 (Ortam şeridi) |
| **Dokunulacak dosyalar** | `index.html`, `panel.mjs`, `panel.css`, `server.mjs`, `.github/workflows/deploy.yml`, `README.md` |

**Neden:** Canlı sitede CSS, JS ve `config.json` mutlak yolla (`/panel.css` gibi) istendiği için `/infinitygym-web/` alt yolunda 404 alınıyor. Panel bu yüzden hiç çalışmıyor.

**Yapılacaklar**
1. `index.html` ve `panel.mjs` içindeki tüm mutlak yolları göreli yap: `./panel.css`, `./panel.mjs`, `./config.json`. `server.mjs` yerelde aynı yolları sunmaya devam etmeli.
2. `index.html` içine `<meta http-equiv="Content-Security-Policy">` ekle:
   - `default-src 'self'`.
   - `connect-src 'self'` ve Supabase adresi. Adres derleme anında bilinmediği için workflow'da `config.json` yazılırken HTML'deki bir yer tutucunun gerçek adresle değiştirilmesi önerilir.
   - `form-action 'none'` ve `base-uri 'none'`.
   - `<meta name="referrer" content="no-referrer">` ekle.
3. Clickjacking koruması: `frame-ancestors` meta ile çalışmaz. Sayfa bir iframe içindeyse içeriği gizleyen küçük bir koruma ekle (`if (window.top !== window.self)`).
4. Ortam bilgisi:
   - Workflow `config.json`'a `"environment":"staging"` alanını yazsın.
   - `server.mjs` için `INFINITY_GYM_ENVIRONMENT` ortam değişkeni ekle (varsayılan `local`).
   - `environment` değeri `production` değilse sayfanın en üstünde kapatılamayan bir şerit göster: "TEST ORTAMI · Buradaki veriler gerçek değildir".
   - Sekme başlığına "[TEST]" ön eki ekle.
5. README'yi yeni ortam değişkeniyle güncelle.

**Bitti sayılması için**
- PR önizlemesinde veya bir fork'un Pages yayınında stil yükleniyor, giriş butonu aktif hale geliyor ve konsolda 404 veya CSP hatası yok.
- Yerel `node server.mjs` ile de aynı sonuç alınıyor.
- GB kabul senaryoları 8.1/34 ve 8.1/35 sağlanıyor.

---

## 4. Aşama 1 · Kimlik ve yetki

### C1 · API sözleşmesi (1. aşama)

| | |
| --- | --- |
| **Depo** | WEB (yalnızca belge: `docs/API-Sozlesmesi.md`) |
| **Bağımlılık** | Yok |
| **Okunacaklar** | GB bölüm 2, 3, 4, 5.1–5.4, 5.12, 6 |

**Yapılacaklar**

GB bölüm 6.2'deki 1. aşama işlemlerinin her biri için şunları yaz:
- Ad, tür (RPC veya Edge Function) ve HTTP yolu.
- Giriş parametreleri: tip, zorunluluk, sınırlar.
- Başarılı yanıtın tam JSON örneği.
- Hata durumları: 401, 403, 409, 422 ve hangi durumda hangisinin döndüğü.
- Hangi yetkinin gerektiği (GB 2.2'deki numarayla).

Ek olarak:
- `permission_catalog` içeriğini kesinleştir: 17 yetkinin anahtarları (`staff.manage`, `members.register` gibi), grup anahtarları, kart metinleri (GB 3.8 tablosu) ve unvan şablonları (GB 2.3).
- `audit_log.action` için işlem türü listesini çıkar (GB 3.5). 2. aşama türleri de listelenir, böylece sonradan enum değişmez.
- `notifications.type` listesini çıkar (GB 4).
- Ortak tipleri tanımla: `Branch`, `StaffSummary`, `Assignment`, `PermissionKey`, `AuditEntry`, `Notification`, `BusinessSettings`.

**Kapsam:** `gym_staff_context`, `gym_dashboard`, `gym_staff_list`, `gym_staff_detail`, `gym_add_assignment`, `gym_end_assignment`, `gym_permission_catalog`, `gym_permission_matrix`, `gym_set_staff_permissions`, `gym_branch_list`, `gym_save_branch`, `gym_set_branch_status`, `gym_setup_state`, `gym_business_settings`, `gym_save_business_settings`, `gym_audit_log`, `gym_search`, `gym_notifications`, `gym_mark_notifications_read`, `gym_password_changed`, `staff-create`, `staff-reset-password`, `staff-disable`.

**Bitti sayılması için:** Belge PR'ı proje sahibince onaylanmış olmalı. Sonraki tüm W1 ve B1 görevleri bu belgeye uyar.

---

### B1.1 · Şema: işletme, şube, personel, görev, yetki, audit, ayarlar

| | |
| --- | --- |
| **Depo** | API · yeni migration |
| **Bağımlılık** | C1 |
| **Okunacaklar** | GB 2, 3.1, 3.5, 6.1 · mevcut `migrations/20261211130000_infinitygym_demo.sql` · `demo_seed.sql` |

**Yapılacaklar**
1. Yeni tablolar: `businesses`, `staff_assignments`, `permission_catalog` (sabit veri ile), `unvan_templates` (veya catalog içinde şablon kolonu), `assignment_permissions`, `audit_log`, `business_settings`, `notifications`.
2. Genişleyen tablolar:
   - `branches`: `business_id`, adres, takvim bölgesi, durum, oluşturma zamanı.
   - `staff`: `business_id`, e-posta, `must_change_password`, durum.
3. Mevcut veriyi taşı:
   - "Infinity Gym" işletmesini oluştur ve "Merkez Şube"yi bu işletmeye bağla.
   - `manager` personeli Şube yöneticisi unvanıyla ve şablon yetkileriyle görev kaydına dönüştür.
   - `trainer` personeli Antrenör unvanıyla ve şablon yetkileriyle görev kaydına dönüştür.
   - `demo-yonetici@infinitygym.example` hesabına `owner` görevi ver.
   - İşlem **tekrar çalıştırılabilir** olmalı: ikinci bir işletme veya ikinci bir owner oluşmamalı (GB 3.1).
4. `audit_log` tablosunda güncelleme ve silme kimseye açık olmamalı (trigger veya izin ile).
5. Tüm yeni tablolarda RLS açık olmalı ve istemci rollerine (`anon`, `authenticated`) hiçbir doğrudan izin verilmemeli. Erişim yalnızca `security definer` RPC'lerle olur.
6. Eski `staff.role` ve `staff.branch_id` kolonları bu görevde **silinmez**. B1.2 eski RPC'leri yeni modele taşıdıktan sonra ayrı bir migration ile kaldırılır.

**Bitti sayılması için**
- **Bu görev mevcut tabloları ve verileri değiştirdiği için uygulamadan önce proje sahibinin onayı gerekir** (ortak kural 1). Önce yalnızca yeni tablolar eklenir, mevcut veriyi taşıyan kısım onaydan sonra ayrı bir migration olarak uygulanır.
- Migration'ın veri taşıma kısmı ikinci kez çalıştırıldığında veri çoğalmıyor.
- Uygulamadan önce ve sonra Android RPC'leri (ortak kural 4) aynı örnek verilerle çağrılıyor ve aynı sonucu veriyor. Karşılaştırma PR'a eklenmiş.
- Demo hesapları (`demo-yonetici`, antrenör, Deniz, Aylin) ve program kayıtları yerinde.
- GB 8.1/1 backend tarafında sağlanıyor.

---

### B1.2 · Yetki çekirdeği ve mevcut RPC'lerin uyarlanması

| | |
| --- | --- |
| **Depo** | API · yeni migration |
| **Bağımlılık** | B1.1 |
| **Okunacaklar** | GB 2.1, 2.4, 3.4, 6.2 (`has_permission` satırı) |

**Yapılacaklar**
1. `gym_private.has_permission(actor, branch, permission)` fonksiyonunu yaz. Kontrol sırası:
   1. Aktif oturum.
   2. Personelin hesabı aktif mi.
   3. Owner mı (1–15 ve 17 için her zaman `true`).
   4. Şubede aktif ve geçerlilik tarihi içinde bir görevi var mı.
   5. O görevde yetki satırı var mı.
   6. Şube aktif mi.
2. `gym_private.require_permission(...)` yardımcısını yaz. Yetki yoksa `42501` hatası verir.
3. `gym_private.audit(action, branch, target_type, target_id, before, after, request_id)` yardımcısını yaz.
4. `gym_private.notify(...)` yardımcısını yaz.
5. Değişmez kuralları ortak yardımcılarda uygula:
   - Kimse kendi yetkisini değiştiremez.
   - Son owner kaldırılamaz.
   - Personel yönetimi yetkisiyle (1) personel ekleyen kişi kendinde olmayan yetkiyi veremez.
6. Mevcut `gym_staff_home`, `gym_trainer_member` ve `gym_publish_program` fonksiyonlarını yeni modele taşı. `gym_staff_home` opsiyonel `branch uuid default null` parametresi alır (verilmezse ilk aktif şube); bunun için sıfır argümanlı eski fonksiyon düşürülüp tek imzalı yenisi oluşturulur (**onay gerektiren adım**, ortak kural 1). Legacy `role` alanı owner için `"manager"` kalır. Owner'ın etkin yetkileri 1–17'dir (Antrenörlük dahil). "Antrenör" kontrolü artık 16 numaralı yetki ve aktif üye atamasıyla yapılır. İmzalar ve yanıt biçimleri değişmez.
7. Ayrı bir migration ile eski `staff.role` ve `staff.branch_id` kolonlarını kaldır. Bunun için önce bunlara başvuran hiçbir fonksiyon kalmadığını doğrula.

**Bitti sayılması için**
- Mevcut panelin antrenör akışı (üye listesi, program yayını, performans okuma) yerelde aynı şekilde çalışıyor.
- Yetkisi kaldırılmış antrenörün yayın isteği reddediliyor.
- GB 8.1/5, 6, 7 backend tarafında sağlanıyor.

---

### B1.3 · Personel ve yetki RPC'leri

| | |
| --- | --- |
| **Depo** | API · yeni migration |
| **Bağımlılık** | B1.2 |
| **Okunacaklar** | GB 2, 3.2–3.5, 3.7, 5.2, 6.2 · C1 sözleşmesi |

**Yapılacaklar**

C1 sözleşmesine birebir uyan şu fonksiyonları yaz: `gym_staff_context`, `gym_staff_list`, `gym_staff_detail`, `gym_add_assignment`, `gym_end_assignment`, `gym_permission_catalog`, `gym_permission_matrix`, `gym_set_staff_permissions`, `gym_audit_log`, `gym_password_changed`.

Bu fonksiyonlarda şu kurallar uygulanır:
- Her yazma işlemi `request_id` ile tekrar güvenlidir ve audit kaydı düşer.
- Yetki değişikliği etkilenen kişiye "Yetkileriniz güncellendi" bildirimi oluşturur.
- Görev sona erdiğinde açık kalmış işlemler reddedilir (has_permission bunu zaten sağlar, test ile doğrulanır).
- Personel yönetimi yetkisi olan kişi yalnızca kendi şubesinde, owner'ı ve Şube yöneticisi unvanlı kişileri düzenlemeden işlem yapabilir.

**Bitti sayılması için**
- GB 8.1'deki 3, 4, 7, 8, 10, 19–26 numaralı senaryoların backend tarafı SQL testleriyle kanıtlanmış.

---

### B1.4 · Şube, kurulum, ayar, dashboard, bildirim ve arama RPC'leri

| | |
| --- | --- |
| **Depo** | API · yeni migration |
| **Bağımlılık** | B1.2 (B1.3 ile paralel yapılabilir) |
| **Okunacaklar** | GB 3.6, 4 (arama, bildirim), 5.1, 5.3, 5.12, 6.2 · C1 |

**Yapılacaklar**
1. Şube fonksiyonları: `gym_branch_list`, `gym_save_branch`, `gym_set_branch_status`.
   - Şube pasife alınınca o şubedeki görevler sona erer.
   - İşletmenin son aktif şubesi pasife alınamaz.
2. `gym_setup_state`: kurulum durumunu **veriden hesaplayıp** döner (işletme adı, aktif şube sayısı, yönetici ve ekip durumu). İlerleme saklanmaz; ayrı bir yazma ucu yoktur.
3. `gym_business_settings` ve `gym_save_business_settings`. Okuma herkese açıktır ama yalnızca gerekli alanları döner. Yazma yalnızca owner'a açıktır.
4. `gym_dashboard(branch)`: yalnızca 1. aşama kartları (GB 5.1, "Aşama 1" satırları). Kartlar kişinin yetkisine göre döner.
5. `gym_notifications` ve `gym_mark_notifications_read`.
6. `gym_search(branch, term)`:
   - Mevcut `members.name` üzerinde arama yapar. Telefon alanı 2. aşamada gelir.
   - Personel yönetimi yetkisi (1) olan kişi personel de arar.
   - Yalnızca Antrenörlük yetkisi olan kişi yalnızca kendi atanmış üyelerini görür.

**Bitti sayılması için**
- GB 8.1'deki 13, 14, 15, 18, 36, 37, 38 numaralı senaryoların backend tarafı testlerle kanıtlanmış.

---

### B1.5 · Edge Function'lar: personel oluşturma, şifre ve devre dışı bırakma

| | |
| --- | --- |
| **Depo** | API · `functions/staff-create`, `functions/staff-reset-password`, `functions/staff-disable` |
| **Bağımlılık** | B1.3 |
| **Okunacaklar** | GB 3.2, 3.3 (Şifremi unuttum), 3.4, 6.2 · ÜB 15.4 (Kimlik, İşlevler) |

**Yapılacaklar**
1. Her fonksiyon aynı ön kontrolleri yapar:
   - Çağıranın JWT'sini doğrular.
   - Yetki kontrolünü bir SQL fonksiyonu üzerinden yapar. Yetki mantığı TypeScript'te tekrar yazılmaz.
2. **staff-create:**
   - Auth kullanıcısını `email_confirm: true` ile oluşturur.
   - Personel kaydını, görevleri ve yetkileri tek bir SQL fonksiyonuyla yazar.
   - Bir adım hata verirse önceki adımları geri alır. Örneğin SQL yazımı başarısızsa açılan Auth kullanıcısı silinir.
   - `request_id` ile tekrar güvenlidir.
3. **staff-reset-password:**
   - Geçici şifre atar ve `must_change_password` bayrağını açar.
   - Kişinin tüm oturumlarını sonlandırır.
4. **staff-disable:** yalnızca owner çağırabilir. Auth tarafında ban uygular ve oturumları iptal eder.
5. Geçici şifrenin süresi `business_settings` tablosundan okunur (varsayılan 72 saat). Süre dolduysa giriş reddedilir ve yeni şifre atanması gerekir.
6. Fonksiyonların nasıl deploy edildiğini, nasıl çağrıldığını ve hangi ortam değişkenlerine ihtiyaç duyduklarını `functions/README` dosyasına yaz. Deploy MCP ile yapılabilir. Service-role anahtarı **agent tarafından girilmez**: secret'ı proje sahibi Supabase panelinden ekler.

**Bitti sayılması için**
- Staging'de GB 8.1'deki 2, 9, 12 numaralı senaryolar sağlanıyor. Oluşturulan test hesapları `test-` önekiyle silinebilir durumda.
- Yetkisiz çağrılar 403 dönüyor.
- Service-role anahtarı hiçbir yanıtta veya logda görünmüyor.

---

### B1.6 · Aşama 1 backend yetki testleri

| | |
| --- | --- |
| **Depo** | API · `supabase/tests/` |
| **Bağımlılık** | B1.3, B1.4, B1.5 |
| **Okunacaklar** | GB 8.1 tamamı, ÜB bölüm 12 "Aynı işletmede üç şube" senaryoları |

**Yapılacaklar**
1. Sentetik bir test verisi kur:
   - Bir işletmede üç şube: Kadıköy, Ataşehir, Beşiktaş.
   - Ayrı bir ikinci işletme.
   - Kişiler: Buğra (owner), Ayşe (17 yetki), Ahmet (Kadıköy'de 3, Ataşehir'de 1 yetki), Mehmet (yalnızca Antrenörlük) ve görevi sona ermiş bir personel.
2. GB 8.1'deki her senaryo için izin verilen ve reddedilen istekleri SQL testi olarak yaz. Testler staging'de çalışır; `supabase/tests/` altına kaydedilir ve MCP ile çalıştırılır. Test kişileri ve işletmeleri `test-` önekiyle oluşturulur, her çalıştırmadan sonra temizlenir.
3. Başka işletmeye erişim, istekteki şube kimliğini değiştirme ve kendi yetkisini değiştirme denemelerini ekle.
4. Testlerin tek komutla nasıl çalıştırılacağını README'ye yaz.

**Bitti sayılması için:** Tüm testler staging'de geçiyor ve test verisi temizlenmiş. Demo verisi çalıştırmadan önceki hâliyle aynı. Kapsanmayan senaryolar PR'da gerekçesiyle listelenmiş.

---

### W1.1 · Panel iskeleti: router, düzen, ortak bileşenler, sahte API

| | |
| --- | --- |
| **Depo** | WEB |
| **Bağımlılık** | T0.1, C1 |
| **Okunacaklar** | GB 4 (tamamı), 3.8 (görsel dil) · C1 sözleşmesi |

**Yapılacaklar**
1. Klasör düzenini kur. Sonraki tüm WEB görevleri bu düzene uyar:
   ```
   index.html
   css/tokens.css  css/layout.css  css/components.css
   js/app.js            başlangıç, config, oturum geri yükleme
   js/router.js         hash yönlendirme, yetki kontrolü
   js/routes.js         rota tablosu (her sayfa görevi buraya bir satır ekler)
   js/api/client.js     fetch sarmalayıcı, hata eşleme (401/403/409/422/ağ)
   js/api/mock.js       C1 sözleşmesine uygun sahte veri (?mock=1 ile açılır)
   js/state.js          oturum, seçili şube, yetki listesi
   js/ui/               toast, dialog, confirm, skeleton, empty, error, badge, table, form yardımcıları
   js/pages/            sayfa modülleri
   ```
2. Hash router:
   - Her rota bir gerekli yetki listesi taşır.
   - Yetki yoksa kullanıcı dashboard'a yönlendirilir ve "Bu sayfaya erişiminiz yok" gösterilir.
   - Kaydedilmemiş form varken rota değişirse uyarı verilir.
3. Düzen:
   - Üst barda arama, şube seçici ve bildirim zili için yer tutucular, ad, unvan rozeti, Kullanıcı değiştir ve Çıkış bulunur.
   - Sol menü yetkiye göre oluşur.
   - Mobil genişlikte menü çekmeceye dönüşür.
4. GB 4'teki "Ortak ekran durumları" tablosunun tüm bileşenlerini yaz: yükleniyor, boş, hata, 403, 401, 409, bağlantı yok şeridi, işlem sürüyor butonu, başarı bildirimi.
5. Yeni sürüm uyarısı: `version.json` okunur. Workflow bu dosyayı commit kimliğiyle yazar.
6. Renk ve aralık değerlerini CSS değişkenleri olarak tanımla. Açık ve koyu tema desteklenir. Mevcut yeşil vurgu rengi (`#d3f983`) korunur.
7. Eski `panel.mjs` ve `panel.css` bu görevde silinmez; W1.7 taşıdıktan sonra kaldırılır. Bu görev yeni iskeleti `index.html` üzerinden açar, eski antrenör ekranı geçici olarak `#/eski` rotasında çalışmaya devam eder.

**Bitti sayılması için**
- `?mock=1` ile açıldığında sahte owner, Ahmet ve Mehmet profilleri arasında geçiş yapılabiliyor ve menüler yetkiye göre değişiyor.
- Tüm ortak durumlar bir demo sayfasında (`#/ui-demo`, yalnızca mock modunda) görüntülenebiliyor.

---

### W1.2 · Giriş, oturum, şifre belirleme, şube seçici ve ekran kilidi

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/login.js`, `js/pages/set-password.js`, `js/session.js`, `js/ui/lock-screen.js`, `js/ui/branch-switcher.js` |
| **Bağımlılık** | W1.1 |
| **Okunacaklar** | GB 3.3, 3.4, 3.6 (Tek şube ve çok şube davranışı) |

**Yapılacaklar**
1. E-posta ve şifreyle giriş yapılır, ardından `gym_staff_context` çağrılır.
   - Aktif görevi olmayan hesaba mesaj gösterilir ve oturum kapatılır.
   - `must_change_password` açıksa yalnızca şifre belirleme ekranı açılır.
2. Token yalnızca bellekte tutulur. `localStorage` ve `sessionStorage` kullanılmaz. "Beni hatırla" seçeneği yoktur.
   - Sayfa yenilenince yeniden giriş istenir. Bu davranış GB 3.3 gereğidir ve PR'da belirtilir.
3. Şube seçici:
   - Tek şubede gizlidir.
   - Owner'da "Tüm şubeler" seçeneği bulunur.
   - Şube değişiminde kaydedilmemiş form uyarısı çıkar ve önceki şubenin verisi temizlenir.
   - Son seçilen şube `localStorage` içinde **yalnızca şube kimliği** olarak tutulabilir (kişisel veri değildir).
4. Ekran kilidi:
   - Süre `business_settings` içinden okunur (varsayılan 10 dakika).
   - Kilit ekranı içeriği gizler ve yalnızca kişinin adı ile şifre alanını gösterir.
   - "Başka kullanıcıyla giriş" butonu oturumu tamamen kapatır.
   - Aynı kişi kilidi açarsa açık form korunur.
   - Üst bardaki **Kullanıcı değiştir** butonu aynı işlemi kilit beklemeden yapar.
5. 401 veya `403 session_inactive` (hata `message` kodu, `permission_denied`'dan ayrıdır; bkz. `API-Sozlesmesi.md`) alındığında giriş ekranına dönülür. Düz yetki hatası (403 `permission_denied`) oturumu kapatmaz. Kaydedilmemiş form varsa önce uyarı gösterilir.

**Bitti sayılması için:** GB 8.1'deki 2, 8, 11, 31 numaralı senaryolar sahte API ile ve (backend hazırsa) staging ile sağlanıyor.

---

### W1.3 · Personel sayfası

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/staff-list.js`, `js/pages/staff-detail.js`, `js/pages/staff-new.js` |
| **Bağımlılık** | W1.2 |
| **Okunacaklar** | GB 3.2, 3.4, 5.2, 2.3 (şablonlar), 2.4 |

**Yapılacaklar**
1. **Liste:**
   - Sütunlar: ad, e-posta, unvan, "3 / 17" yetki sayısı, açık yetki gruplarının ikonları, durum.
   - Arama ve filtreler.
   - Owner için "Tüm şubeler" görünümünde şube sütunu bulunur.
2. **Yeni personel formu:**
   - Alanlar: ad, e-posta, geçici şifre (otomatik öneri ve kopyala butonu), şubeler, unvan ve yetki kutuları.
   - Unvan seçilince yetki kutuları şablona göre işaretlenir.
   - Personel yönetimi yetkisi (1) olan kişi yalnızca Resepsiyon ve Antrenör unvanını seçebilir ve kutuları değiştiremez.
   - Form `staff-create` fonksiyonunu çağırır.
   - Başarılı olunca geçici şifre bir kez gösterilir ve "Bu şifreyi personele iletin" uyarısı çıkar.
3. **Detay sayfası:**
   - Görevler tablosu.
   - İşlemler: Görev ekle, Görevden al, Geçici şifre ata, Hesabı devre dışı bırak (yalnızca owner).
   - O kişiye ait işlem geçmişi.
   - Yetkiler sekmesi için yer tutucu (W1.4 doldurur).
4. Tüm yazma işlemlerinde onay penceresi, işlem sürüyor durumu ve hata eşleme kullanılır.

**Bitti sayılması için:** GB 8.1'deki 2, 3, 7, 9, 12, 25 numaralı senaryoların arayüz tarafı sağlanıyor.

---

### W1.4 · Yetki ekranı ve Hesabım → Yetkilerim

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/staff-permissions.js`, `js/ui/permission-card.js`, `js/ui/permission-preview.js` |
| **Bağımlılık** | W1.3 |
| **Okunacaklar** | GB 3.7 ve 3.8 (tamamı), 2.2, 2.3 |

**Yapılacaklar**
1. Kart düzeni:
   - Her yetki bir kart olarak gösterilir: ad, "Ne işe yarar", "Örnek", "Açılır" ve gerekiyorsa "⚠ Hassas" etiketi.
   - Kartlar ikonlu gruplar altında listelenir.
   - Metinler koda yazılmaz, `gym_permission_catalog` sonucundan okunur.
2. Üst bölüm:
   - Şube sekmeleri ve "Tüm şubelerinde aynı" anahtarı.
   - "Tümünü seç", "Temizle" ve şablon butonları. Şablon butonunun üzerine gelince hangi yetkileri işaretleyeceği listelenir.
   - Sayaç.
3. Canlı önizleme: "Ahmet panelde ne görecek?" paneli menü, yapabilecekleri ve yapamayacaklarını gösterir. Mobilde bu panel açılır kapanır bir bölüm olur.
4. Hassas yetki açılırken onay penceresi çıkar. Birbirini tamamlayan yetkiler için ipuçları gösterilir (GB 3.8 madde 5).
5. Kaydetmeden önce sonuç cümleleriyle özet gösterilir. Kayıt `gym_set_staff_permissions` ile yapılır.
6. Personel listesine "Yetki tablosu" görünümü eklenir (kişi × yetki).
7. **Hesabım → Yetkilerim** bölümü "Yapabileceklerim" ve "Yapamadıklarım" kartlarını salt okunur olarak gösterir.
8. "Yetkileriniz güncellendi" bilgisi bir kez gösterilir.

**Bitti sayılması için:** GB 8.1'deki 19–30 numaralı senaryoların arayüz tarafı sağlanıyor.

---

### W1.5 · Şubeler, kurulum sihirbazı ve işletme ayarları

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/branches.js`, `js/pages/branch-detail.js`, `js/pages/setup-wizard.js`, `js/pages/settings.js` |
| **Bağımlılık** | W1.2 |
| **Okunacaklar** | GB 3.6, 5.3, 5.12 |

**Yapılacaklar**
1. **Şube listesi:** ad, durum, yöneticiler (yoksa "Owner yönetiyor" bilgi etiketi), personel sayısı, üye sayısı.
2. **Şube ekleme ve düzenleme formu.**
3. **Şube detayı:** "Yönetici ata" (W1.3'ün personel seçme ve yeni personel akışını kullanır), personel listesi, pasife alma. Pasife alırken etkilenen görev sayısı uyarısı çıkar ve son aktif şube koruması uygulanır.
4. **Kurulum sihirbazı:**
   - Adımlar: işletme bilgisi → şubeler → yöneticiler (isteğe bağlı, "Şubeyi ben yöneteceğim" seçeneğiyle) → ekip (isteğe bağlı).
   - İlerleme saklanmaz. Zorunlu kısım (işletme adı ve en az bir aktif şube) bitince Dashboard açılır; atlanan yönetici ve ekip adımları Dashboard'da "Kurulumu tamamla" kartı olarak gösterilir (`gym_setup_state` verisinden).
   - Owner'ın aktif şubesi yoksa dashboard yerine sihirbaz açılır.
5. **İşletme ayarları:** GB 5.12 tablosundaki 1. aşama alanları. KVKK bölümü 2. aşamada etkinleşir; bu görevde yer tutucu olarak kalır.

**Bitti sayılması için:** GB 8.1'deki 13, 14, 15, 18, 36 numaralı senaryoların arayüz tarafı sağlanıyor.

---

### W1.6 · Dashboard, bildirim zili, genel arama, işlem geçmişi ve Hesabım

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/dashboard.js`, `js/pages/audit-log.js`, `js/pages/account.js`, `js/ui/notification-bell.js`, `js/ui/global-search.js` |
| **Bağımlılık** | W1.2 |
| **Okunacaklar** | GB 3.5, 4 (arama, bildirim), 5.1, 5.4 |

**Yapılacaklar**
1. **Dashboard:** 1. aşama kartları kişinin yetkisine göre gösterilir. Owner "Tüm şubeler" seçtiğinde şube özeti kartı çıkar.
2. **Bildirim zili:** okunmamış sayısı, liste, tıklayınca ilgili sayfaya gitme, okundu işaretleme. Bildirimler sayfa açılışında ve 60 saniyede bir yeniden alınır.
3. **Genel arama:** `/` kısayolu, en az 2 karakter, 300 ms gecikmeli istek, klavyeyle gezinme. Sonuç seçilince ilgili detay açılır; üye detayı 2. aşamaya kadar yer tutucudur.
4. **İşlem geçmişi:** filtreler (kişi, işlem türü, tarih), sayfalama ve sade cümleli satırlar. Örnek: "12 Ara 14:05 · Ahmet Y. · Üyelik iptal edildi".
5. **Hesabım:** ad, e-posta, görevler ve şifre değiştirme. Yetkilerim bölümünü W1.4 doldurur.

**Bitti sayılması için:** GB 8.1'deki 10, 37, 38, 39 numaralı senaryoların arayüz tarafı sağlanıyor.

---

### W1.7 · Mevcut antrenör ekranını yeni iskelete taşıma

| | |
| --- | --- |
| **Depo** | WEB · `js/pages/my-members.js` · `panel.mjs` ve `panel.css` silinir |
| **Bağımlılık** | W1.2 (backend tarafında B1.2) |
| **Okunacaklar** | Mevcut `panel.mjs` · GB 5.6 (yalnızca bugünkü kapsam) |

**Yapılacaklar**
1. Bugünkü antrenör akışını `#/uyelerim` sayfasına taşı: atanmış üyeler, program yayını (katalog araması, set ve tekrar), performans tablosu, sürüm çakışması (409) ve `request_id` mantığı. Bu görevde yeni özellik eklenmez.
2. Sayfa 16 numaralı yetki (Antrenörlük) ile açılır.
3. Taşıma bittikten sonra eski `panel.mjs`, `panel.css` ve `#/eski` rotası silinir.

**Durum notu (🟦):** `js/pages/uyelerim.js` yazıldı, mock modunda (`?mock=1`, `js/api/mock-uyelerim.js`) doğrulandı; eski `panel.mjs`, `panel.css`, `css/legacy.css`, `js/pages/eski.js`, `#/eski` rotası ve legacy şablonu silindi. ✅ için eksik: gerçek Supabase'e karşı uçtan uca deneme (özellikle `gym_staff_home(branch)` B1.2'de yayınlanınca) ve demo planındaki antrenör akışının gerçek veriyle provası.

**Bitti sayılması için:**
- Demo planındaki antrenör akışı (`InfinityGym/docs/InfinityGym-Demoda-Yapilacaklar.md`) yeni panelde aynı şekilde çalışıyor.
- GB 8.1/17 sağlanıyor.

---

### D1 · Aşama 1 yayın kontrolü 👤

| | |
| --- | --- |
| **Bağımlılık** | B1.6, W1.3–W1.7 |
| **Onay** | WEB PR'larının `main`'e birleştirilmesi ve secret girilmesi için proje sahibinin açık onayı alınır. |

Migration'lar ve fonksiyonlar API görevlerinde zaten staging'e uygulanmış olur (ortak kural 1). Bu görev bir **toplu kontrol ve yayın** adımıdır.

**Yapılacaklar**
1. MCP'nin bağlı olduğu proje kimliğini bir kez daha doğrula.
2. Staging'e uygulanmış migration listesini (MCP) repodaki dosyalarla karşılaştır. Fark varsa nedenini yaz.
3. Güvenlik ve performans uyarılarını (advisors) oku. Yeni tablolarda RLS açık olduğunu ve istemci rollerine doğrudan izin verilmediğini doğrula.
4. Edge Function'ların deploy edildiğini ve service-role secret'ının proje sahibi tarafından girildiğini teyit et.
5. Test verisi (`test-` önekli) kalmadığını kontrol et.
6. WEB PR'larını `main` dalına birleştir (onayla). Pages yayınını kontrol et.
7. `demo-yonetici` hesabıyla giriş yapıp owner olarak açıldığını doğrula.

**Bitti sayılması için:** Uygulanan migration listesi, deploy edilen fonksiyonlar ve Pages commit kimliği PR veya not olarak kaydedilmiş. Geri dönüş yolu (yedekten dönüş) yazılmış.

---

### Q1 · Aşama 1 uçtan uca doğrulama

| | |
| --- | --- |
| **Bağımlılık** | D1 |
| **Okunacaklar** | GB 8.1 |

**Yapılacaklar**
1. Staging'de sentetik hesaplarla GB 8.1'deki 1–31 ve 34–39 numaralı senaryoları elle veya tarayıcı otomasyonuyla çalıştır.
2. 16, 32 ve 33 numaralı senaryolar 2. ve 4. aşama özelliklerine bağlı olduğu için ilgili aşamaya bırakılır.
3. Android demo akışını (üye girişi, program görme, set kaydı) tekrar dene ve bozulma olmadığını doğrula.

**Bitti sayılması için:** Her senaryonun sonucu (geçti, kaldı, ertelendi) ve ekran görüntüsü veya kayıt bilgisi bir doğrulama notunda listelenmiş. Kalan hatalar için yeni görev açılmış.

---

## 5. Aşama 2 · Üye operasyonu

Bu aşamanın görevleri aşama 1 bittikten sonra C2 ile netleşir. Aşağıdaki kapsam başlangıç tanımıdır.

### C2 · API sözleşmesi (2. aşama)
- **Depo:** WEB · `docs/API-Sozlesmesi.md` (ekleme)
- **Okunacaklar:** GB 5.5, 5.6, 5.7, 5.11, 5.13, 6.1 (2. aşama satırları)
- **Yapılacaklar:** Üye, üyelik dönemi, şube erişimi, dondurma, iptal, tahsilat, mükerrer kontrolü, birleştirme, CSV aktarımı, QR aktivasyon kodu, antrenör kodu, beslenme hedefi, KVKK talebi, dışa aktarma ve üye geçmişi için RPC biçimleri yazılır.
- **Ayrıca:** Android ile ortak olan uçlar (QR aktivasyonunun telefonda tüketilmesi, antrenör kodu, beslenme hedefi seçimi) Android tarafıyla birlikte işaretlenir.

### B2.1 · Üye, üyelik dönemi ve şube erişimi şeması
- **Okunacaklar:** GB 5.5, ÜB 1 ve 3, ÜB 9 ("Üye ve işletme üyeliği", "Şube erişim hakkı").
- **Yapılacaklar:**
  - `members` tablosu genişletilir: soyad, telefon, e-posta, doğum tarihi, cinsiyet, acil durum kişisi, KVKK onay sürümü, anonimleştirildi işareti.
  - Yeni tablolar: üyelik dönemleri (başlangıç, bitiş, paket adı ve liste fiyatı anlık görüntüsü, iptal türü ve etkin bitiş zamanı), şube erişim hakları, geçici erişim, dondurmalar.
  - Mevcut `membership_status` ve `expires_on` verileri yeni modele taşınır.
  - Android'in kullandığı üye RPC'leri çalışmaya devam eder.
- **Bitti sayılması için:** Mevcut demo üyeleri yeni modelde aynı durum ve bitiş tarihiyle görünüyor.

### B2.2 · Tahsilat şeması ve RPC'leri
- **Okunacaklar:** GB 5.7, ÜB 3 ("İşletmede alınan ödeme kaydı").
- **Yapılacaklar:**
  - Tahsilat tablosu: tutar, para birimi, tarih, ödeme şekli, liste fiyatı farkı notu, kaydeden kişi.
  - Düzeltme ve iade zinciri.
  - Listeleme (yetki 8) ve düzeltme/iade (yetki 9) RPC'leri.
  - Toplam, tahsilat eksi iade olarak hesaplanır.
  - Her işlem audit kaydı düşer.
- **Bitti sayılması için:** GB 8.1/33 ve ÜB 12'deki 20.000 TL senaryosu testlerle kanıtlanmış.

### B2.3 · Üyelik işlemleri RPC'leri ve QR aktivasyon kodu
- **Yapılacaklar:**
  - Tek işlemde kayıt: üye, dönem, şubeler, antrenör, tahsilat, KVKK onayı. `request_id` ile tekrar güvenli.
  - Yenileme, iptal (hemen veya dönem sonunda), dondurma, geçici erişim.
  - Antrenör ataması ve değiştirme: önceki atama aynı işlemde sona erer. Aktif atama tekliği sunucuda korunur.
  - QR aktivasyon kodu: kısa süreli, tek kullanımlık, üyeye bağlı. Telefon tarafında tüketen RPC Android ile koordine edilir.
- **Bitti sayılması için:** GB 8.1/32 ve ÜB 12'deki üyelik senaryoları testlerle kanıtlanmış.

### B2.4 · Mükerrer kontrolü, birleştirme ve CSV aktarımı
- **Okunacaklar:** GB 5.5 (mükerrer bölümü ve CSV), ÜB 4 madde 1.
- **Yapılacaklar:** `gym_duplicate_check`, `gym_merge_members` ve CSV aktarım RPC'si. Tekrar aktarım üye çoğaltmaz ve paneldeki değişiklikleri ezmez. Çakışmalar inceleme listesine düşer.

### B2.5 · Antrenör: program durumu, antrenör kodu, beslenme hedefi 👤
- **Neden onay:** Program sürüm modeli ve beslenme hedefi şeması Android ile ortaktır. Şema kararı proje sahibi ve Android tarafıyla birlikte verilir.
- **Yapılacaklar:**
  - Atanmış üyelerin program durumu: yok, taslak, yayında, gelecekte başlayacak.
  - Antrenör kodu üretme (ÜB 5).
  - `trainer_nutrition_targets` tablosu ve `gym_set_nutrition_target` RPC'si. Antrenör üyenin hangi hedefi takip ettiğini görebilir ama üyenin kendi değerlerini göremez.
- **Not:** Haftalık program editörü (ÜB 6) büyük bir iştir ve Android'i doğrudan etkiler. Ayrı bir görev olarak açılması önerilir.

### B2.6 · KVKK talepleri, dışa aktarma ve üye geçmişi
- **Okunacaklar:** GB 3.5, 5.11, 5.13.
- **Yapılacaklar:**
  - `kvkk_requests` tablosu ve RPC'leri. Anonimleştirmede tahsilat tutarları korunur.
  - `gym_export`: yetki 17 ve sayfa yetkisi birlikte aranır, filtre ve şube sınırına uyulur, her indirme audit kaydı düşer.
  - `gym_member_history`.
  - Telefon araması `gym_search` fonksiyonuna eklenir.

### W2.1 – W2.9 · Web görevleri

| Kimlik | Kapsam | Okunacaklar | Ana senaryolar |
| --- | --- | --- | --- |
| W2.1 | Üyeler listesi (durum rozetleri, arama, filtre), üye detayı (dönem, şubeler, antrenör, tahsilatlar, **Geçmiş** sekmesi), genel aramanın üye detayına bağlanması | GB 5.5, 3.5 | 8.1/32 |
| W2.2 | Yeni kayıt formu: kişisel bilgiler, paket (fiyat yoksa serbest metin), şubeler, antrenör, tahsilat ve liste fiyatı farkı, KVKK onayı, mükerrer uyarısı, kayıt sonrası QR kodu | GB 5.5 | 8.2/1, 3, 4 |
| W2.3 | Üye detayındaki işlemler: yenile, iptal (iki seçenek ve etkin bitiş zamanı), dondur, geçici erişim, antrenör değiştir, QR kodunu yeniden üret. Yetki yoksa açıklayıcı not gösterilir. | GB 5.5, 3.8 | 8.1/29 |
| W2.4 | Tahsilatlar: liste, filtre, toplam, düzeltme ve iade akışı, tahsilat detayında düzeltme zinciri | GB 5.7 | 8.1/33 |
| W2.5 | CSV aktarım sihirbazı (yükleme, alan eşleştirme, önizleme, çakışma listesi), olası mükerrerler listesi ve yan yana birleştirme ekranı | GB 5.5 | 8.2/2 |
| W2.6 | Üyelerim: program durumları, mevcut editörün korunması, antrenör kodu (geri sayımla), beslenme hedefi formu ve geçmişi | GB 5.6 | 8.2/5 |
| W2.7 | KVKK talebi kaydetme (üye detayı), owner için Ayarlar → KVKK talepleri listesi (30 gün geri sayımı), ayarlardaki KVKK bölümü, tüm listelerde Dışa aktar butonu ve uyarı penceresi | GB 5.11, 5.12, 5.13 | 8.2/6, 7 |
| W2.8 | Yardım sayfası (yetkiye göre kartlar), ilk giriş turu, form alanı ipuçları | GB 5.14 | 8.2/8 |
| W2.9 | Dashboard 2. aşama kartları (tahsilat, aktivasyon bekleyenler, bitecek üyelikler) | GB 5.1 | – |

W2.1 ile W2.4 C2'den hemen sonra paralel başlayabilir. W2.2, W2.3, W2.5 ve W2.7 W2.1'in detay sayfası iskeletini bekler. W2.8 en sona kalır, çünkü diğer ekranların metinlerine ihtiyaç duyar.

### D2 👤 ve Q2
- **D2:** D1 ile aynı kontrol adımları uygulanır. Üye verisini değiştiren veya taşıyan her migration (B2.1, B2.4) ortak kural 1 gereği onay ister ve öncesinde `gym_backup_` kopyası alınır.
- **Q2:** GB 8.1/32 ve 33, GB 8.2'nin tamamı ve ÜB 12'deki üyelik, tahsilat ve antrenör senaryoları doğrulanır. Android uygulamasıyla QR aktivasyonu ve beslenme hedefi seçimi birlikte denenir.

---

## 6. Aşama 3 ve 4 · Başlangıç tanımı

Bu görevler önceki aşama bittiğinde C3 ve C4 sözleşme görevleriyle ayrıntılandırılır. Şimdilik yalnızca kapsamları sabittir.

| Kimlik | Kapsam | Okunacaklar | Not |
| --- | --- | --- | --- |
| B3.1 | Şube envanteri (tür, isteğe bağlı adet, alan özellikleri, sürüm), hareket hariç tutma, katalogdaki `equipment_options` ile uygunluk hesabı ve sayıları | GB 5.8, ÜB 3 "Şube envanteri ve hareket kataloğu" | Android katalog filtresi de bu hesabı kullanır |
| B3.2 | Çalışma saatleri, şubede gösterilecek antrenör listesi, duyuru ve kampanya, üyelik fiyatları (geçerlilik tarihli) | GB 5.9 | Fiyat listesi B2.1'deki paket anlık görüntüsünü besler |
| W3.1 | Envanter sayfası, uygunluk özetleri, başka şubeden kopyalama | GB 5.8 | |
| W3.2 | Şube sayfası (saatler, antrenörler, duyurular, kampanyalar, fiyatlar) ve kayıt formundaki paket alanının fiyat listesine bağlanması | GB 5.9, 5.5 | |
| B4.1 👤 | Grup dersleri, rezervasyon, devir, otomatik iptal ve bildirimler | GB 5.10, ÜB 3 ve 12 | Rezervasyon Android'de yapılır, şema ortak |
| B4.2 | Kalıcı transfer (taslak, onay, geçiş tarihinde uygulama), geçici erişimin süresi dolunca kapanması | GB 5.10, ÜB 3 | Zamanlanmış iş gerekebilir |
| B4.3 | Şube raporları (yetki 15) ve owner için şubeler arası karşılaştırma (tekil üye sayımı) | GB 5.10, ÜB 3 "Raporlama" | |
| W4.1 | Grup dersleri: takvim, ders formu, katılımcı listesi, iptal, saat değiştirme, devir, devralma | GB 5.10 | |
| W4.2 | Transferler: taslak formu, onay listesi | GB 5.10 | GB 8.1/16 burada doğrulanır |
| W4.3 | Raporlar: tarih aralığı, şube seçimi, karşılaştırma tablosu, dışa aktarma | GB 5.10, 5.13 | |

---

## 7. Agent'a görev verirken kullanılacak kısa metin

```
Görev: <görev kimliği> · <başlık>
Depo: <WEB veya API yolu>
Önce oku: docs/Web-Panel-Gorevler.md bölüm 1 (ortak kurallar) ve görevin kendi bölümü,
          ardından görevde listelenen Web-Panel-Gereksinimleri.md bölümleri
          ve (varsa) docs/API-Sozlesmesi.md.
Kurallar: task/<görev-id>-<kisa-ad> dalında çalış, PR aç, main'e push etme.
          Supabase'e yalnızca MCP ile, bölüm 1.2 kural 1'e uygun dokun:
          önce bağlı projeyi doğrula, mevcut tablo/fonksiyon değiştiren
          migration'ı uygulamadan önce proje sahibine sor.
Bitince: PR açıklamasına karşılanan senaryo numaralarını yaz,
         Web-Panel-Gorevler.md'deki durum tablosunu güncelle.
```

---

## 8. Aşama 1 web kodlaması sonrası bilinen eksikler

Durum (kodlama günü, commit öncesi): T0.1, W1.1–W1.3, W1.5–W1.7 yazıldı ve **sahte API (`?mock=1`) ile** tarayıcıda denendi. Gerçek Supabase'e karşı hiçbiri denenmedi (hepsi 🟦). C1 sözleşmesi yazıldı, proje sahibinin onayı bekliyor. W1.4 (yetki ekranı) ve tüm backend görevleri (B1.x) başlamadı. W1.5 doğrulaması tam değil (açık tema ve bazı genişlikler, ayarlar sayfasında kaydedilmemiş form uyarısı, şubeyi yeniden aktif etme, pasif şubede "Yönetici ata" davranışı denenmedi).

### 8.1 Karar ve sözleşme değişikliği gerektirenler

| # | Eksik | Nerede düzelir | Not |
| :-: | --- | --- | --- |
| 1 | Owner'a `gym_staff_home` boş katalog dönüyor; atanmış üyesi olsa bile program yayımlayamıyor. Atanmış üye ayrımı hoca **adıyla** yapılıyor. | B1.2 (AS-21) 👤 | Üye satırına `mine` ve `trainer_id` alanı; owner'a katalog. |
| 2 | Şube özeti kartında yönetici adı ve şube başına personel sayısı yok. | B1.4 (AS-22) | `gym_dashboard.branches_overview` genişler. |
| 3 | Yalnızca `audit.view` olan kişi işlem geçmişi filtresini dolduramıyor. | B1.3/B1.4 (AS-23) | |
| 4 | Owner dışı personel şube listesini ve ayarları hiç göremiyor (kartta "salt görüntüleme" yazıyordu). | Karar: kart maddesi kalkar mı, uç eklenir mi (AS-24) | |
| 5 | Logo gösterilmiyor: CSP dış resmi engelliyor. | T0.1 dosyası + karar (AS-27) | `img-src` eklemek veya Storage. |
| 6 | `gym_save_branch` hata `details` biçimi, `dry_run` ve `inactive` kişi davranışı belirsiz. | B1.4 (AS-25) | Web iki biçimi de işliyor. |
| 7 | Gönüllü şifre değişiminin audit kaydı belirsiz. | B1.3/B1.5 (AS-26) | |
| 8 | Ekran kilidi açma yeni Auth oturumu açıyor; eski oturum düşebilir, JWT yenileme yok. | Gerçek ortamda deneme, gerekirse W1.2 revizyonu (AS-28) | |
| 9 | İşlem geçmişi menüsü ayrı satır; GB "Personel → İşlem geçmişi" diyor. | Owner kararı | GB bölüm 9'a işlendi. |

### 8.2 Web tarafında yapılacak küçük işler

| # | İş | Görev |
| :-: | --- | --- |
| 1 | Ayarlardan kilit süresi değişince yeni süre anında geçerli olsun (`session.js` `setSession` sonrası süreyi yeniden okusun). Şimdi bir sonraki girişte geçerli. | W1.2 revizyonu |
| 2 | `client.js` istek iptalini (`AbortSignal`) desteklesin; genel arama eski isteği ağda iptal etsin. | W1.1/W1.6 revizyonu |
| 3 | Profil değiştirirken "Profil değişti" bildirimleri üst üste birikiyor. | W1.1 revizyonu (mock) |
| 4 | W1.5 test matrisini tamamla (açık tema, ayarlar kaydedilmemiş form uyarısı, yeniden aktif etme, pasif şubede "Yönetici ata"). | W1.5 revizyonu |
| 5 | `staff-create` formunda `owner` unvanı yok; owner atama yalnızca detaydaki "Görev ekle" ile. Kabul edilebilir mi? | W1.3 (karar) |
| 6 | Mock tutarlılığı: `mock-subeler.js` `gym_setup_state`'i geçersiz kıldığı için `?setup=done` ve `?mockfail=gym_setup_state` anahtarları etkisiz. | W1.5/W1.6 |
| 7 | Görev kartlarındaki dosya adları (`my-members.js`, `login.js`, `audit-log.js`, `account.js` …) gerçek Türkçe adlarla değiştirilsin: `uyelerim.js`, `giris.js`, `islem-gecmisi.js`, `hesabim.js`, `personel*.js`, `subeler.js`, `kurulum.js`, `ayarlar.js`. | Belge düzeltmesi |

### 8.3 Henüz doğrulanamayanlar (hiçbir göreve ✅ verilmedi)

- **Gerçek Supabase:** Auth giriş ve çıkış, tüm `gym_*` RPC'leri, `staff-create`, `staff-reset-password`, `staff-disable`, `gym_password_changed` ve AS-5 doğrulaması. B1.x görevleri ve D1 sonrasında Q1'de denenecek. Auth hata gövdesi alanları (`error_code`, `msg`) belgeden varsayıldı.
- **Canlı Pages:** T0.1'in gerçek yayınında şerit, CSP ve yollar; workflow'un (`_site` derlemesi, `version.json` adımı) GitHub'da hiç çalıştırılmamış olması.
- **Tarayıcı kapsamı:** yalnızca Chromium (headless ve Chrome kanalı). Firefox, Safari, ekran okuyucu, gerçek Chrome'da pano kopyalama (geçici şifre) denenmedi. `last_owner` hatası arayüzden tetiklenemedi.
- **Yönetici rolü (`audit.view` olup owner olmayan) ve kısıtlı personelin görev ekleme hata dalları** (`cannot_grant`, `protected_target`) uçtan uca denenmedi.
- **Android demo akışı** yeni panelde gerçek veriyle prova edilmedi (W1.7).

### 8.4 Sonraki adım sırası

1. Proje sahibi C1'i ve 8.1'deki kararları onaylar.
2. W1.4 (yetki ekranı, W1.3 ve W1.6'nın bıraktığı bağlantı noktalarına: `personel-detay.js` içindeki `yetkilerSekmesiniKur`, `js/ui/yetkilerim.js` `renderYetkilerim`).
3. Yeni oturumda Supabase MCP ile B1.1 → B1.6 (onay kuralları bölüm 1.2).
4. D1 ve Q1: gerçek Supabase ile birleşik doğrulama; 8.3 listesi burada kapanır.
