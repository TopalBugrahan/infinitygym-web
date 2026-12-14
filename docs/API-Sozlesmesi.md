# Infinity Gym Web Paneli · API Sözleşmesi (1. aşama)

**Görev** C1 · **Sürüm** 1.1 taslak · **Tarih** 14 Aralık 2026
**Kaynaklar** `Web-Panel-Gereksinimleri.md` (GB) bölüm 2, 3, 4, 5.1–5.4, 5.12, 6 · `InfinityGym/supabase/migrations/*.sql`

Bu belge web paneli (W1.x) ile backend (B1.x) arasındaki sözleşmedir. İki taraf da buna uyar. Değişiklik gerekirse önce bu belge güncellenir, sonra kod yazılır. Belgede kod yoktur, yalnızca çağrı biçimleri vardır.

**İçindekiler:** 1 Genel kurallar · 2 Ortak tipler · 3 Yetki kataloğu · 4 İşlem geçmişi türleri · 5 Bildirim türleri · 6 Uçlar · 7 Korunan mevcut uçlar · 8 Kararlar ve açık sorular

---

## 1. Genel kurallar

### 1.1 Çağrı biçimi

| | RPC (veritabanı fonksiyonu) | Edge Function |
| --- | --- | --- |
| Yol | `POST {SUPABASE_URL}/rest/v1/rpc/<ad>` | `POST {SUPABASE_URL}/functions/v1/<ad>` |
| Başlıklar | `apikey: <sb_publishable_...>`, `Authorization: Bearer <access_token>`, `Content-Type: application/json` | aynı |
| Gövde | Parametreler JSON nesnesi olarak, anahtarlar fonksiyon argüman adlarıyla birebir aynı. Parametresi olmayan uçlarda `{}`. | JSON nesnesi |
| Başarı | `200` ve fonksiyonun döndürdüğü JSON | `200` veya `201` ve JSON |

- Tüm anahtarlar `snake_case`. Tarih `YYYY-MM-DD`, zaman damgası UTC ISO 8601 (`2026-12-14T09:30:00Z`), kimlikler küçük harfli UUID.
- Tablolara doğrudan erişim yoktur. İstemci yalnızca bu belgedeki uçları çağırır.
- Opsiyonel parametreler `null` gönderilebilir veya hiç gönderilmeyebilir. İkisi aynı anlama gelir.

### 1.2 Yazma uçları ve `request_id`

Her yazma ucu `request_id` (UUID, istemci üretir) alır.
- Aynı `request_id` ve **aynı içerik** tekrar gelirse işlem ikinci kez yapılmaz, ilk sonuç aynen döner (audit kaydı da bir tane kalır).
- Aynı `request_id` farklı içerikle gelirse `409 request_id_conflict`.
- İstemci yeni bir niyet için yeni UUID üretir. Aynı niyetin tekrarı (çift tıklama, ağ yeniden denemesi) aynı UUID'yi kullanır.

### 1.3 Sayfalama

Liste uçları `limit` ve `cursor` alır. `cursor` anlamı istemci için kapalı (opak) bir metindir. Yanıttaki `next_cursor` `null` ise liste biter. `cursor` aynı filtrelerle kullanılmalıdır.

### 1.4 Hata biçimi

Hem RPC hem Edge Function hatayı **aynı gövdeyle** döner (PostgREST biçimi):

```json
{ "code": "PT403", "message": "permission_denied", "details": "payments.adjust", "hint": null }
```

- İstemci **HTTP durumuna** ve **`message`** alanına bakar. `message` makine okunur sabit koddur (bölüm 1.5). Kullanıcıya gösterilecek metin istemcidedir.
- `details` insan okunur ek bilgidir (örneğin eksik yetki anahtarı, hatalı alan adı). Arayüzde yalnızca "Ayrıntılar" altında gösterilir.
- `code` PostgREST'in `PT` + HTTP durumu biçimidir. İstemci kullanmaz.
- **Mevcut** (korunan) uçlar farklı davranır, bkz. bölüm 7.3.

### 1.5 Hata kodları

| HTTP | `message` | Anlamı | Varsayılan Türkçe metin |
| :-: | --- | --- | --- |
| 401 | (geçit) | JWT yok, geçersiz veya süresi dolmuş. Yanıtı PostgREST / Edge geçidi üretir, gövdesi bu belgenin biçiminde olmayabilir. | Oturum sona erdi. Yeniden giriş yapın. |
| 403 | `session_inactive` | JWT geçerli ama sunucudaki oturum artık aktif değil (iptal edilmiş, çıkış yapılmış veya sonlandırılmış). `permission_denied`'dan **ayrıdır**. | Oturum sona erdi. Yeniden giriş yapın. |
| 403 | `permission_denied` | Çağıranın bu işlem için yetkisi yok. `details` eksik yetkiyi söyler. | Bu işlem için yetkiniz yok. Yöneticinize başvurun. |
| 403 | `owner_only` | İşlem yalnızca owner'a ait | Bu işlemi yalnızca işletme yöneticisi yapabilir. |
| 403 | `no_active_assignment` | Hesabın aktif görevi yok (owner değil) | Hesabınızın aktif bir görevi yok. Yöneticinizle görüşün. |
| 403 | `account_disabled` | Hesap devre dışı | Hesabınız devre dışı bırakılmış. Yöneticinizle görüşün. |
| 403 | `password_change_required` | `must_change_password` açıkken izinli iki uç dışındaki çağrı | Devam etmek için yeni şifrenizi belirleyin. |
| 403 | `temp_password_expired` | Geçici şifrenin süresi dolmuş | Geçici şifrenizin süresi doldu. Yöneticinizle görüşün. |
| 403 | `self_change_forbidden` | Kimse kendi yetkisini veya şifresini bu uçlarla değiştiremez | Kendi yetkilerinizi değiştiremezsiniz. |
| 403 | `cannot_grant` | Çağıran, vermeye çalıştığı yetkiye kendisi sahip değil | Kendinizde olmayan bir yetkiyi veremezsiniz. |
| 403 | `protected_target` | Owner olmayan çağıran, owner veya Şube yöneticisi unvanlı kişiyi düzenlemeye çalıştı | Bu kişinin görevini düzenleyemezsiniz. |
| 404 | `not_found` | Kayıt yok **veya çağıranın kapsamında değil** (başka işletme/şube). İkisi ayırt edilmez. | Kayıt bulunamadı. |
| 409 | `request_id_conflict` | Aynı `request_id` farklı içerikle | İşlem tekrarlanamadı. Sayfayı yenileyip yeniden deneyin. |
| 409 | `version_conflict` | Kayıt, istemci okuduktan sonra başka biri tarafından değiştirildi (genel sürüm çakışması; `expected_version` / sürüm alanı olan uçlar) | Bu kayıt siz düzenlerken başka biri tarafından değiştirildi. Güncel hâli yüklendi. |
| 409 | `assignment_exists` | Kişinin o şubede zaten aktif görevi var | Bu kişinin bu şubede zaten bir görevi var. |
| 409 | `email_in_use_staff` | E-posta bir personele ait | Bu e-posta zaten kayıtlı. Mevcut personele görev ekleyin. |
| 409 | `email_in_use_member` | E-posta bir üye hesabına ait | Bu e-posta bir üye hesabına ait. Farklı bir e-posta kullanın. |
| 422 | `validation_failed` | Genel doğrulama hatası. `details`: `alan: sebep`. | Girilen bilgileri kontrol edin. |
| 422 | `invalid_permission` | Bilinmeyen yetki anahtarı, tekrar eden anahtar veya owner'ın sabit yetkisi | Geçersiz yetki seçimi. |
| 422 | `invalid_title` | Bu çağrıda kullanılamayan unvan | Geçersiz unvan. |
| 422 | `template_required` | Owner olmayan çağıran şablon dışı yetki gönderdi | Bu unvan için yetkileri değiştiremezsiniz. |
| 422 | `owner_assignment_fixed` | Owner görevinin yetkileri düzenlenemez | Owner yetkileri değiştirilemez. |
| 422 | `invalid_dates` | `ends_on < starts_on` | Bitiş tarihi başlangıçtan önce olamaz. |
| 422 | `last_owner` | Son aktif owner kaldırılıyor veya kapatılıyor | Son işletme yöneticisi kaldırılamaz. |
| 422 | `last_active_branch` | İşletmenin son aktif şubesi pasife alınıyor | İşletmenin en az bir aktif şubesi olmalı. |
| 422 | `branch_required` | Şube parametresi zorunlu (owner dışı çağıranda `null` veya kurulum tamamlanırken şube yok) | Şube seçin. |
| 422 | `term_too_short` | Arama metni 2 karakterden kısa | En az 2 karakter girin. |
| 422 | `weak_password` | Geçici şifre ilkeyi karşılamıyor | Şifre yeterince güçlü değil. |
| 422 | `password_not_changed` | `gym_password_changed` çağrıldı ama şifre değişmemiş | Şifreniz henüz değiştirilmedi. |

**İstemci kuralı:** `401` ve `403 session_inactive` ikisi de "oturum bitti" akışını tetikler (giriş ekranına dön, bellekteki veriyi temizle). Diğer tüm `403`'ler yetki hatasıdır ve oturumu kapatmaz. İstemci `403`'leri HTTP durumuyla değil **`message` koduyla** ayırt eder.

Yeni bir kod gerekirse bu tabloya eklenir. Uç bazında hata tabloları yalnızca **o uca özgü** durumları listeler. Her uç ayrıca şunları dönebilir: `401`, `403 session_inactive`, `403 account_disabled`, `403 no_active_assignment`, `403 password_change_required`, `403 temp_password_expired`. (İstisna: `gym_staff_context` ve `gym_password_changed`, bölüm 1.6.)

### 1.6 Yetki kontrolü sırası ve şifre değişimi

Her korumalı uç aynı sırayla kontrol eder:
1. Aktif oturum (JWT geçersizse geçit `401`, sunucu oturumu aktif değilse `403 session_inactive`).
2. Hesap devre dışı değil (`403 account_disabled`).
3. `must_change_password` açıksa ve uç `gym_staff_context` veya `gym_password_changed` değilse `403 password_change_required`. Geçici şifrenin süresi dolmuşsa `403 temp_password_expired`.
4. Owner değilse en az bir aktif görev (`403 no_active_assignment`).
5. Uca özgü yetki kontrolü (`403 permission_denied` veya `owner_only`).
6. Kapsam: hedef kayıt çağıranın şube/işletme kapsamında değilse `404 not_found`.
7. Doğrulama (`422`) ve iş kuralları (`409`).

Owner'ın örtük yetkileri: **1–17 numaralı yetkilerin tamamı her şubede açıktır**, `trainer.work` (16) dahil (GB 2.1). Owner antrenörün sahip olduğu her yetkiye de sahiptir. **Gizlilik sınırı owner için de aynıdır:** owner bir üyenin performans ve ölçüm verisini yalnızca o üyeye **aktif atanmışsa** görür (örneğin `gym_trainer_member` aktif atanmamış owner'a `403 Assigned trainer required` döner). Owner'a ait işlemler (şube yönetimi, yetki verme, işletme ayarları, owner atama, hesabı devre dışı bırakma) yetki anahtarı olmadan yalnızca owner'a açıktır.

---

## 2. Ortak tipler

```
Uuid        string (küçük harfli UUID)
Date        "YYYY-MM-DD"
Timestamp   "YYYY-MM-DDTHH:MM:SSZ"
PermissionKey   bölüm 3.1'deki 17 anahtardan biri
Title       "owner" | "branch_manager" | "receptionist" | "trainer" | "custom"
```

### 2.1 Branch

```json
{
  "id": "20000000-0000-4000-8000-000000000001",
  "business_id": "10000000-0000-4000-8000-000000000001",
  "name": "Kadıköy",
  "address": "Caferağa Mah. Moda Cad. 12, Kadıköy",
  "timezone": "Europe/Istanbul",
  "status": "active",
  "created_at": "2026-12-11T10:00:00Z",
  "managers": [ { "staff_id": "30000000-0000-4000-8000-000000000003", "name": "Ahmet Yılmaz" } ],
  "owner_managed": false,
  "staff_count": 4,
  "active_member_count": 120
}
```

- `status`: `active` | `inactive`.
- `managers`: o şubede aktif **Şube yöneticisi unvanlı** kişiler. Boşsa `owner_managed` `true` olur (arayüz "Owner yönetiyor" der).
- `staff_count`: şubede aktif görevi olan kişi sayısı (owner hariç). `active_member_count`: aktif üyelik durumundaki üyeler.
- `address` `null` olabilir.

**BranchLite** (`gym_staff_context` içinde): `{ "id", "name", "status", "timezone" }`.

### 2.2 StaffSummary

```json
{
  "id": "30000000-0000-4000-8000-000000000003",
  "name": "Ahmet Yılmaz",
  "email": "ahmet@example.com",
  "status": "active",
  "created_at": "2026-12-12T08:00:00Z"
}
```

`status`: `active` | `must_change_password` | `inactive` (hiç aktif görevi yok) | `disabled` (hesap devre dışı). Öncelik: `disabled` > `must_change_password` > `inactive` > `active`.

### 2.3 Assignment

```json
{
  "id": "40000000-0000-4000-8000-000000000001",
  "staff_id": "30000000-0000-4000-8000-000000000003",
  "branch_id": "20000000-0000-4000-8000-000000000001",
  "branch_name": "Kadıköy",
  "title": "custom",
  "permissions": ["members.register", "members.cancel", "members.freeze"],
  "permission_count": 3,
  "fixed": false,
  "starts_on": "2026-12-12",
  "ends_on": null,
  "ended_at": null,
  "ended_by": null,
  "status": "active",
  "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
}
```

- `status`: `active` | `scheduled` (`starts_on` gelecekte) | `ended` (`ended_at` dolu veya `ends_on` geçmiş).
- `branch_id` ve `branch_name` yalnızca `title: "owner"` görevinde `null`'dır (işletme geneli).
- `fixed`: `true` yalnızca owner görevinde. Bu durumda `permissions` **etkin** yetkileri verir (1–17, toplam 17) ve düzenlenemez.
- `ended_by`: `{ "id", "name" }` veya `null`.
- `permission_count` her zaman `permissions.length`'tir. Toplam 17'dir (`gym_permission_catalog.total`).

### 2.4 AuditEntry

```json
{
  "id": "60000000-0000-4000-8000-000000000001",
  "at": "2026-12-14T09:30:00Z",
  "actor": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" },
  "branch_id": "20000000-0000-4000-8000-000000000001",
  "branch_name": "Kadıköy",
  "action": "staff.permissions_changed",
  "label": "Yetkiler değiştirildi",
  "target_type": "assignment",
  "target_id": "40000000-0000-4000-8000-000000000001",
  "target_label": "Ahmet Yılmaz · Kadıköy",
  "before": { "permissions": ["members.register"] },
  "after": { "permissions": ["members.register", "members.cancel", "members.freeze"] },
  "request_id": "80000000-0000-4000-8000-000000000001"
}
```

- `label` sunucuda üretilir (bölüm 4). `target_label` **okuma anında** çözülür; silinmiş/anonimleştirilmiş üyede "Silinmiş üye #1234" gibi döner. Kayıtlarda kişisel veri tutulmaz, yalnızca kimlikler.
- `before` / `after` JSON'dur ve işlem türüne göre değişir. Şifre, sağlık verisi, yemek ve su kaydı **hiçbir zaman** girmez.
- `actor` `null` olabilir (sistem işlemi).
- `branch_id` `null` ise kayıt yalnızca owner'a görünür (örneğin `settings.changed`).

### 2.5 Notification

```json
{
  "id": "70000000-0000-4000-8000-000000000001",
  "type": "permissions_updated",
  "created_at": "2026-12-14T09:30:00Z",
  "read_at": null,
  "title": "Yetkileriniz güncellendi",
  "body": "Üyelik iptali eklendi.",
  "route": "#/hesabim",
  "branch_id": "20000000-0000-4000-8000-000000000001",
  "target": { "type": "assignment", "id": "40000000-0000-4000-8000-000000000001" }
}
```

`title` ve `body` sunucuda Türkçe üretilir. `route` tıklanınca gidilecek hash yoludur. `branch_id` ve `target` `null` olabilir.

### 2.6 BusinessSettings

```json
{
  "scope": "full",
  "business_id": "10000000-0000-4000-8000-000000000001",
  "name": "Infinity Gym",
  "logo_url": null,
  "currency": "TRY",
  "default_timezone": "Europe/Istanbul",
  "lock_timeout_minutes": 10,
  "temp_password_valid_hours": 72,
  "required_member_fields": [],
  "duplicate_check_fields": ["phone", "name_birth_date"],
  "kvkk_notice_text": "",
  "kvkk_notice_version": 0,
  "anonymize_after_days": null,
  "permission_templates": {
    "branch_manager": ["staff.manage","audit.view","members.register","members.cancel","members.freeze","transfers.prepare","transfers.approve","payments.view","payments.adjust","inventory.manage","hours.manage","classes.manage"],
    "receptionist": ["members.register","members.cancel","members.freeze","transfers.prepare"],
    "trainer": ["inventory.manage","trainer.work"]
  },
  "updated_at": "2026-12-14T09:00:00Z"
}
```

- `scope`: `full` (owner) veya `basic`. `basic` yanıtta **yalnızca** şunlar bulunur: `scope`, `business_id`, `name`, `logo_url`, `currency`, `default_timezone`, `lock_timeout_minutes`, `required_member_fields`, `duplicate_check_fields`, `kvkk_notice_version`.
- `required_member_fields` seçenekleri: `email`, `birth_date`, `gender`, `emergency_contact`, `source_member_no`. Ad, soyad ve telefon her zaman zorunludur ve listede yer almaz.
- `duplicate_check_fields` seçenekleri: `phone`, `name_birth_date`.
- `kvkk_notice_version` metin her değiştiğinde sunucuda 1 artar. İstemci göndermez.
- `permission_templates` `custom` unvanını içermez (her zaman boştur).
- `anonymize_after_days` `null` = tanımlı değil.

---

## 3. Yetki kataloğu (`permission_catalog`, sabit veri)

### 3.1 Yetkiler

Sıra ve numara GB 2.2 ile aynıdır. Metin sütunları GB 3.8 kart metinleridir.

| # | Anahtar | Grup | Ad | Hassas | Açılan yollar (`routes`) |
| :-: | --- | --- | --- | :-: | --- |
| 1 | `staff.manage` | team | Personel yönetimi | ⚠ | `#/personel` |
| 2 | `audit.view` | team | İşlem geçmişi | | `#/personel` |
| 3 | `members.register` | members | Üye kaydı ve yenileme | | `#/uyeler` |
| 4 | `members.cancel` | members | Üyelik iptali | ⚠ | `#/uyeler` |
| 5 | `members.freeze` | members | Dondurma ve geçici erişim | | `#/uyeler` |
| 6 | `transfers.prepare` | members | Transfer hazırlama | | `#/transferler` |
| 7 | `transfers.approve` | members | Transfer onayı | | `#/transferler` |
| 8 | `payments.view` | money | Tahsilatları görme | | `#/tahsilatlar` |
| 9 | `payments.adjust` | money | Tahsilat düzeltme ve iade | ⚠ | `#/tahsilatlar` |
| 10 | `inventory.manage` | branch | Envanter | | `#/envanter` |
| 11 | `hours.manage` | branch | Çalışma saatleri | | `#/sube-icerik` |
| 12 | `content.manage` | branch | Duyuru ve kampanya | | `#/sube-icerik` |
| 13 | `prices.manage` | branch | Üyelik fiyatları | ⚠ | `#/sube-icerik` |
| 14 | `classes.manage` | branch | Grup dersi yönetimi | | `#/dersler` |
| 15 | `reports.branch` | reports | Şube raporları | | `#/raporlar` |
| 16 | `trainer.work` | trainer | Antrenörlük | | `#/uyelerim`, `#/dersler` |
| 17 | `data.export` | data | Dışa aktarma | ⚠ | (yok, sayfalardaki "Dışa aktar" butonu) |

**Owner ve Antrenörlük (16):** owner'da 17 yetkinin tamamı etkindir. Bu yüzden `#/uyelerim` yolu owner'da **her zaman** görünür. Yetki ekranında owner satırı kilitlidir ve 17 yetkinin hepsi, "Antrenörlük" adıyla birlikte dolu görünür.

Her yetki için `what` (Ne işe yarar), `example` (Örnek) ve `opens` (Açılır) metinleri:

| # | `what` | `example` | `opens` |
| :-: | --- | --- | --- |
| 1 | Ekibe yeni kişi ekler, görevden alır, şifre yeniler. | Yeni başlayan resepsiyon görevlisinin hesabını açar. | Personel |
| 2 | Panelde kimin ne yaptığını görür. | "Dün bu üyeyi kim iptal etti?" sorusunun cevabını bulur. | Personel → İşlem geçmişi |
| 3 | Yeni üye kaydeder, üyeliği yeniler, ödemeyi girer, QR kod üretir, antrenör atar. | Yeni gelen üyeyi kaydeder ve aldığı 20.000 TL'yi girer. | Üyeler |
| 4 | Üyeliği hemen veya dönem sonunda bitirir. | "Artık gelmeyeceğim" diyen üyenin üyeliğini kapatır. | Üyeler → İptal |
| 5 | Üyeliği belirli tarihler için dondurur, başka şubeye geçici giriş izni verir. | Tatile giden üyenin üyeliğini 2 hafta dondurur. | Üyeler → Dondur, Geçici erişim |
| 6 | Üyenin ana şubesini değiştirme talebini hazırlar. | Taşınan üyenin Beşiktaş'a geçiş talebini oluşturur. | Transferler |
| 7 | Hazırlanan şube değişikliği talebini onaylar veya reddeder. | Beşiktaş'a geçiş talebini onaylar. | Transferler → Onay |
| 8 | Şubede alınan ödemelerin listesini ve toplamını görür. | "Bu ay ne kadar tahsil ettik?" sorusunun cevabını görür. | Tahsilatlar |
| 9 | Yanlış girilen ödemeyi düzeltir, iadeyi kaydeder. | 2.000 yerine 20.000 yazılması gereken kaydı düzeltir. | Tahsilatlar → Düzelt, İade |
| 10 | Şubedeki alet ve alanları girer. | Yeni gelen koşu bandını listeye ekler. | Envanter |
| 11 | Açılış ve kapanış saatlerini, tatil günlerini girer. | Bayramda salonun kapalı olacağını girer. | Şube sayfası → Saatler |
| 12 | Üyelerin uygulamada gördüğü duyuru ve kampanyaları yayınlar. | "Arkadaşını getir, %20 indirim" kampanyasını açar. | Şube sayfası → Duyurular |
| 13 | Paket fiyatlarını belirler. | Aylık üyeliği 2.000 TL'den 2.200 TL'ye çıkarır. | Şube sayfası → Fiyatlar |
| 14 | Herhangi bir grup dersini iptal eder, saatini değiştirir, başka hocaya verir. | Hocası hasta olan pilates dersini başka hocaya devreder. | Grup dersleri |
| 15 | Şubenin üye sayısını, yeni kayıtları ve gelirini görür. | "Bu ay kaç yeni üye geldi?" sorusunun cevabını görür. | Raporlar |
| 16 | Üyelere hoca olarak atanabilir, onlara program yazar, kaldırdıkları ağırlıkları görür, beslenme hedefi girer, kendi grup dersini açar. | Kendisine atanan üyeye haftalık program hazırlar. | Üyelerim, Grup dersleri |
| 17 | Görebildiği listeleri Excel dosyası olarak bilgisayara indirir. | Ay sonunda tahsilat listesini muhasebeye göndermek için indirir. | Sayfalardaki "Dışa aktar" butonu |

**Önizleme kısa metinleri** (`can` / `cannot`, "Bu kişi panelde ne görecek?" paneli). GB'de yalnızca örnekleri verilmiştir; kalanı önerilen ifadedir (bölüm 8, AS-13):

| # | `can` | `cannot` |
| :-: | --- | --- |
| 1 | Personel ekleyebilir ve görevden alabilir | Personel ekleyemez |
| 2 | İşlem geçmişini görebilir | İşlem geçmişini göremez |
| 3 | Yeni üye kaydı yapabilir | Yeni üye kaydedemez |
| 4 | Üyelik iptal edebilir | Üyelik iptal edemez |
| 5 | Üyelik dondurabilir ve geçici erişim verebilir | Üyelik donduramaz |
| 6 | Şube değiştirme talebi hazırlayabilir | Şube değiştirme talebi hazırlayamaz |
| 7 | Şube değiştirme talebini onaylayabilir | Şube değiştirme talebini onaylayamaz |
| 8 | Tahsilat listesini ve toplamlarını görebilir | Tahsilat toplamlarını göremez |
| 9 | Tahsilat düzeltebilir ve iade kaydedebilir | Tahsilat düzeltemez |
| 10 | Ekipman listesini düzenleyebilir | Ekipman listesini düzenleyemez |
| 11 | Çalışma saatlerini değiştirebilir | Çalışma saatlerini değiştiremez |
| 12 | Duyuru ve kampanya yayınlayabilir | Duyuru ve kampanya yayınlayamaz |
| 13 | Üyelik fiyatlarını değiştirebilir | Fiyat değiştiremez |
| 14 | Grup derslerini iptal edebilir veya devredebilir | Başkasının grup dersine müdahale edemez |
| 15 | Şube raporlarını görebilir | Şube raporlarını göremez |
| 16 | Üyelere antrenör olarak program yazabilir | Antrenör olarak çalışamaz |
| 17 | Listeleri Excel olarak indirebilir | Liste indiremez |

### 3.2 Gruplar

| Anahtar | Ad | İkon | Açıklama | Yetkiler |
| --- | --- | :-: | --- | --- |
| `team` | Ekip | 👥 | Personel ekleme ve kayıtları görme | 1, 2 |
| `members` | Üyeler | 🧾 | Üyelerle ilgili günlük işler | 3–7 |
| `money` | Para | 💰 | Tahsilat ve iade | 8, 9 |
| `branch` | Şube | 🏢 | Şubenin bilgileri ve içerikleri | 10–14 |
| `reports` | Raporlar | 📊 | Şubenin genel durumu | 15 |
| `trainer` | Antrenörlük | 🏋️ | Üyelere hocalık | 16 |
| `data` | Veri | 📤 | Listeleri bilgisayara indirme | 17 |

### 3.3 Unvan şablonları (varsayılan)

| Unvan (`title`) | Etiket | Yetkiler | Adet |
| --- | --- | --- | :-: |
| `branch_manager` | Şube yöneticisi | 1–11 ve 14 (`staff.manage`, `audit.view`, `members.register`, `members.cancel`, `members.freeze`, `transfers.prepare`, `transfers.approve`, `payments.view`, `payments.adjust`, `inventory.manage`, `hours.manage`, `classes.manage`) | 12 |
| `receptionist` | Resepsiyon | `members.register`, `members.cancel`, `members.freeze`, `transfers.prepare` | 4 |
| `trainer` | Antrenör | `inventory.manage`, `trainer.work` | 2 |
| `custom` | Özel | (yok) | 0 |

`owner` unvanı şablon değildir. Owner'ın etkin yetkileri 1–17'nin tamamıdır. Fiyat, kampanya, şube raporu ve dışa aktarma (12, 13, 15, 17) hiçbir şablonda yoktur (GB 2.3).

Etkin şablonlar `business_settings.permission_templates` içinde saklanır (bölüm 2.6). Katalog yanıtındaki `templates` o anki **etkin** değerlerdir.

### 3.4 İpuçları ve onay metni

Bunlar da katalog yanıtında gelir. İstemci mantığı: bir `hint` için, `when_on_any` listesinden **en az biri** açık ve `when_off_all` listesindeki **hepsi** kapalıysa `message` gösterilir (engel değil, öneridir). `{name}` kişinin adıyla değiştirilir.

```json
{
"hints": [
  { "when_on_any": ["payments.adjust"], "when_off_all": ["payments.view"],
    "message": "{name} tahsilat düzeltebilecek ama tahsilat listesini göremeyecek. Tahsilatları görme yetkisini de açmak ister misiniz?" },
  { "when_on_any": ["members.cancel", "members.freeze"], "when_off_all": ["members.register"],
    "message": "{name} üyeleri arayıp iptal veya dondurma yapabilecek, yeni üye kaydedemeyecek." }
]
}
```

Hassas bir yetki açılırken onay penceresi çıkar. Metin yetkinin `confirm` alanındadır. GB yalnızca `members.cancel` için metin verir: `"{name} üyelikleri iptal edebilecek. İptal edilen üye salona giremez. Devam edilsin mi?"`. Diğer hassas yetkilerde `confirm` `null`'dır ve istemci şu yedek metni kullanır: `"{name} için '{ad}' yetkisi açılacak. Devam edilsin mi?"`.

---

## 4. İşlem geçmişi türleri (`audit_log.action`)

Kayıt yalnızca eklenir. 1. aşamada yazılanlar **kalın**, diğerleri sonraki aşamalar için ayrılmıştır (enum sonradan değişmesin diye). Etiket (`label`) sunucuda üretilir.

| `action` | `target_type` | Etiket |
| --- | --- | --- |
| **`staff.created`** | staff | Personel eklendi |
| **`staff.assignment_added`** | assignment | Göreve eklendi |
| **`staff.assignment_ended`** | assignment | Görevden alındı |
| **`staff.permissions_changed`** | assignment | Yetkiler değiştirildi |
| **`staff.password_reset`** | staff | Geçici şifre atandı |
| **`staff.password_changed`** | staff | Şifre değiştirildi |
| **`staff.disabled`** | staff | Hesap devre dışı bırakıldı |
| **`staff.owner_granted`** | staff | İşletme yöneticisi yapıldı |
| **`branch.created`** | branch | Şube açıldı |
| **`branch.updated`** | branch | Şube bilgisi güncellendi |
| **`branch.deactivated`** | branch | Şube pasife alındı |
| **`branch.activated`** | branch | Şube yeniden aktif edildi |
| **`settings.changed`** | business_settings | İşletme ayarı değiştirildi |
| `member.registered` | member | Üye kaydedildi |
| `member.renewed` | member | Üyelik yenilendi |
| `member.dates_changed` | member | Üyelik tarihi değiştirildi |
| `member.branch_access_changed` | member | Şube erişimi değiştirildi |
| `member.cancelled` | member | Üyelik iptal edildi |
| `member.frozen` | member | Üyelik donduruldu |
| `member.temp_access_granted` | member | Geçici şube erişimi verildi |
| `member.trainer_assigned` | member | Antrenör atandı |
| `member.activation_code_created` | member | Aktivasyon kodu üretildi |
| `member.merged` | member | Üye kayıtları birleştirildi |
| `member.anonymized` | member | Üye anonimleştirildi |
| `transfer.prepared` | transfer | Transfer hazırlandı |
| `transfer.approved` | transfer | Transfer onaylandı |
| `transfer.rejected` | transfer | Transfer reddedildi |
| `payment.recorded` | payment | Tahsilat girildi |
| `payment.corrected` | payment | Tahsilat düzeltildi |
| `payment.refunded` | payment | İade kaydedildi |
| `price.changed` | price | Fiyat değiştirildi |
| `campaign.published` | campaign | Kampanya yayınlandı |
| `campaign.removed` | campaign | Kampanya kaldırıldı |
| `announcement.published` | announcement | Duyuru yayınlandı |
| `announcement.removed` | announcement | Duyuru kaldırıldı |
| `hours.changed` | hours | Çalışma saati değiştirildi |
| `inventory.published` | inventory | Envanter yayınlandı |
| `class.cancelled` | class | Ders iptal edildi |
| `class.rescheduled` | class | Ders saati değiştirildi |
| `class.handed_over` | class | Ders devredildi |
| `export.performed` | export | Liste dışa aktarıldı |
| `kvkk.request_received` | kvkk_request | KVKK talebi alındı |
| `kvkk.request_resolved` | kvkk_request | KVKK talebi sonuçlandırıldı |
| `program.published` (öneri) | program | Program yayınlandı |
| `nutrition_target.set` (öneri) | nutrition_target | Beslenme hedefi girildi |

`before` / `after` içeriği (1. aşama):
- `staff.assignment_added`: `after` = `{ "title", "branch_id", "permissions", "starts_on", "ends_on" }`.
- `staff.assignment_ended`: `before` = aynı alanlar, `after` = `{ "ended_at" }`.
- `staff.permissions_changed`: `before` / `after` = `{ "permissions": [...] }`. Etkilenen **her görev için ayrı kayıt** yazılır.
- `branch.*`: `before` / `after` değişen alanlar.
- `settings.changed`: yalnızca değişen anahtarlar. `kvkk_notice_text` için metin yerine `kvkk_notice_version` değişimi yazılır.
- Şifre ve geçici şifre hiçbir kayıtta yer almaz.

---

## 5. Bildirim türleri (`notifications.type`)

Yalnızca panel içi bildirimdir. E-posta ve telefon bildirimi yoktur. 1. aşamada yalnızca `permissions_updated` üretilir. Diğerleri tür listesi sabit kalsın diye ayrılmıştır.

| `type` | Alıcı | Başlık | `route` | Aşama |
| --- | --- | --- | --- | :-: |
| `permissions_updated` | Yetkisi değişen personel | Yetkileriniz güncellendi | `#/hesabim` | 1 |
| `transfer_approval_pending` | `transfers.approve` sahipleri ve (şubede onaylayan yoksa) owner | Onayınızı bekleyen transfer var | `#/transferler` | 4 |
| `trainer_members_unassigned` | `members.register` sahipleri | Antrenörü görevden alınan üyeler antrenörsüz kaldı | `#/uyeler` | 2 |
| `kvkk_request_received` | Owner | KVKK talebi geldi | `#/ayarlar` | 2 |
| `class_handover_open` | O şubedeki `trainer.work` sahipleri | Devre açılmış ders var | `#/dersler` | 4 |

`permissions_updated` gövdesi eklenen ve kaldırılan yetkileri adıyla yazar. Örnek: `"Üyelik iptali eklendi. Tahsilatları görme kaldırıldı."`

---

## 6. Uçlar

### 6.0 Uç özeti

| # | Uç | Tür | Yol | Yetki |
| :-: | --- | --- | --- | --- |
| 1 | `gym_staff_context` | RPC | `/rest/v1/rpc/gym_staff_context` | Giriş yapmış personel |
| 2 | `gym_password_changed` | RPC | `/rest/v1/rpc/gym_password_changed` | Personelin kendisi |
| 3 | `gym_permission_catalog` | RPC | `/rest/v1/rpc/gym_permission_catalog` | Tüm personel |
| 4 | `gym_staff_list` | RPC | `/rest/v1/rpc/gym_staff_list` | Owner, 1 |
| 5 | `gym_staff_detail` | RPC | `/rest/v1/rpc/gym_staff_detail` | Owner, 1 |
| 6 | `gym_add_assignment` | RPC | `/rest/v1/rpc/gym_add_assignment` | Owner, 1 |
| 7 | `gym_end_assignment` | RPC | `/rest/v1/rpc/gym_end_assignment` | Owner, 1 |
| 8 | `gym_set_staff_permissions` | RPC | `/rest/v1/rpc/gym_set_staff_permissions` | Owner |
| 9 | `gym_permission_matrix` | RPC | `/rest/v1/rpc/gym_permission_matrix` | Owner |
| 10 | `gym_branch_list` | RPC | `/rest/v1/rpc/gym_branch_list` | Owner |
| 11 | `gym_save_branch` | RPC | `/rest/v1/rpc/gym_save_branch` | Owner |
| 12 | `gym_set_branch_status` | RPC | `/rest/v1/rpc/gym_set_branch_status` | Owner |
| 13 | `gym_setup_state` | RPC | `/rest/v1/rpc/gym_setup_state` | Owner |
| 14 | `gym_business_settings` | RPC | `/rest/v1/rpc/gym_business_settings` | Tüm personel (kapsam sınırlı) |
| 15 | `gym_save_business_settings` | RPC | `/rest/v1/rpc/gym_save_business_settings` | Owner |
| 16 | `gym_dashboard` | RPC | `/rest/v1/rpc/gym_dashboard` | Tüm personel (kartlar yetkiye göre) |
| 17 | `gym_audit_log` | RPC | `/rest/v1/rpc/gym_audit_log` | Owner, 2 |
| 18 | `gym_search` | RPC | `/rest/v1/rpc/gym_search` | Tüm personel (sonuçlar yetkiye göre) |
| 19 | `gym_notifications` | RPC | `/rest/v1/rpc/gym_notifications` | Tüm personel |
| 20 | `gym_mark_notifications_read` | RPC | `/rest/v1/rpc/gym_mark_notifications_read` | Tüm personel |
| 21 | `staff-create` | Edge Function | `/functions/v1/staff-create` | Owner, 1 |
| 22 | `staff-reset-password` | Edge Function | `/functions/v1/staff-reset-password` | Owner, 1 |
| 23 | `staff-disable` | Edge Function | `/functions/v1/staff-disable` | Owner |

"Owner, 1" = owner veya çağıranın ilgili şubede `staff.manage` yetkisi olması. Sayı GB 2.2'deki yetki numarasıdır.

---

### 6.1 Oturum ve katalog

#### 6.1.1 `gym_staff_context`

Girişten hemen sonra çağrılır. `must_change_password` açıkken de çalışır.

- **Yetki:** giriş yapmış herhangi bir personel hesabı.
- **Parametre:** yok (`{}`).

**Başarılı yanıt** (Ahmet, iki şubede görevli):

```json
{
  "user": {
    "id": "30000000-0000-4000-8000-000000000003",
    "name": "Ahmet Yılmaz",
    "email": "ahmet@example.com",
    "must_change_password": false,
    "temp_password_expires_at": null
  },
  "business": { "id": "10000000-0000-4000-8000-000000000001", "name": "Infinity Gym", "logo_url": null },
  "is_owner": false,
  "lock_timeout_minutes": 10,
  "assignments": [
    {
      "id": "40000000-0000-4000-8000-000000000001",
      "staff_id": "30000000-0000-4000-8000-000000000003",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "title": "custom",
      "permissions": ["members.register", "members.cancel", "members.freeze"],
      "permission_count": 3,
      "fixed": false,
      "starts_on": "2026-12-12",
      "ends_on": null,
      "ended_at": null,
      "ended_by": null,
      "status": "active",
      "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
    },
    {
      "id": "40000000-0000-4000-8000-000000000002",
      "staff_id": "30000000-0000-4000-8000-000000000003",
      "branch_id": "20000000-0000-4000-8000-000000000002",
      "branch_name": "Ataşehir",
      "title": "custom",
      "permissions": ["trainer.work"],
      "permission_count": 1,
      "fixed": false,
      "starts_on": "2026-12-12",
      "ends_on": null,
      "ended_at": null,
      "ended_by": null,
      "status": "active",
      "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
    }
  ],
  "branches": [
    { "id": "20000000-0000-4000-8000-000000000001", "name": "Kadıköy", "status": "active", "timezone": "Europe/Istanbul" },
    { "id": "20000000-0000-4000-8000-000000000002", "name": "Ataşehir", "status": "active", "timezone": "Europe/Istanbul" }
  ],
  "permissions_by_branch": {
    "20000000-0000-4000-8000-000000000001": ["members.register", "members.cancel", "members.freeze"],
    "20000000-0000-4000-8000-000000000002": ["trainer.work"]
  }
}
```

- `assignments`: yalnızca **aktif** görevler. Owner için `title: "owner"`, `branch_id: null`, `fixed: true` olan bir görev gelir.
- `branches`: çağıranın erişebildiği **aktif** şubeler. Owner için işletmenin tüm aktif şubeleri.
- `permissions_by_branch`: her şube için **etkin** yetki listesi. Owner'da her aktif şubede 1–17'nin tamamı. Menü ve butonlar buna göre çizilir. Sunucu yine de her istekte kendisi kontrol eder.
- `is_owner`: owner görevi aktif mi.
- Şifre değişimi bekleniyorsa (`must_change_password: true`) yalnızca `user`, `business`, `is_owner: false`, `lock_timeout_minutes` dolu gelir. `assignments` ve `branches` `[]`, `permissions_by_branch` `{}` olur. `temp_password_expires_at` dolu gelir.

**Hatalar:**

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `session_inactive` | JWT geçerli ama sunucu oturumu aktif değil (JWT geçersizse geçit `401` döner) |
| 403 | `account_disabled` | Hesap devre dışı |
| 403 | `temp_password_expired` | `must_change_password` açık ve `temp_password_expires_at` geçmiş |
| 403 | `no_active_assignment` | Owner değil ve aktif görevi yok. İstemci mesajı gösterip oturumu kapatır. |

#### 6.1.2 `gym_password_changed`

Personel yeni şifresini Supabase Auth ile belirledikten **sonra** çağırır (`PUT /auth/v1/user` ile `{ "password": ... }`). Bayrağı kapatır.

- **Yetki:** personelin kendisi.
- **Parametre:** yok (`{}`).

**Başarılı yanıt:**

```json
{ "must_change_password": false }
```

Bayrak zaten kapalıysa aynı yanıt döner (idempotent).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `temp_password_expired` | Süre dolmuş. Şifre değiştirme de reddedilir. |
| 422 | `password_not_changed` | Sunucu, şifrenin bayrak açıldıktan sonra değişmediğini görüyor (AS-5) |

Başarıda `staff.password_changed` audit kaydı yazılır.

#### 6.1.3 `gym_permission_catalog`

Yetki kartlarının tüm metinlerini ve şablonları döner. Panel bunları koda gömmez.

- **Yetki:** tüm personel.
- **Parametre:** yok (`{}`).

**Başarılı yanıt** (kısaltılmış: `permissions` içinde 17 öğe bulunur, yalnızca ikisi gösterilmiştir):

```json
{
  "total": 17,
  "owner_fixed": ["staff.manage","audit.view","members.register","members.cancel","members.freeze","transfers.prepare","transfers.approve","payments.view","payments.adjust","inventory.manage","hours.manage","content.manage","prices.manage","classes.manage","reports.branch","trainer.work","data.export"],
  "groups": [
    { "key": "team", "name": "Ekip", "icon": "👥", "description": "Personel ekleme ve kayıtları görme", "order": 1 }
  ],
  "permissions": [
    {
      "number": 4,
      "key": "members.cancel",
      "group": "members",
      "name": "Üyelik iptali",
      "what": "Üyeliği hemen veya dönem sonunda bitirir.",
      "example": "\"Artık gelmeyeceğim\" diyen üyenin üyeliğini kapatır.",
      "opens": "Üyeler → İptal",
      "routes": ["#/uyeler"],
      "can": "Üyelik iptal edebilir",
      "cannot": "Üyelik iptal edemez",
      "sensitive": true,
      "confirm": "{name} üyelikleri iptal edebilecek. İptal edilen üye salona giremez. Devam edilsin mi?",
      "order": 4
    },
    {
      "number": 16,
      "key": "trainer.work",
      "group": "trainer",
      "name": "Antrenörlük",
      "what": "Üyelere hoca olarak atanabilir, onlara program yazar, kaldırdıkları ağırlıkları görür, beslenme hedefi girer, kendi grup dersini açar.",
      "example": "Kendisine atanan üyeye haftalık program hazırlar.",
      "opens": "Üyelerim, Grup dersleri",
      "routes": ["#/uyelerim", "#/dersler"],
      "can": "Üyelere antrenör olarak program yazabilir",
      "cannot": "Antrenör olarak çalışamaz",
      "sensitive": false,
      "confirm": null,
      "order": 16
    }
  ],
  "templates": [
    { "title": "branch_manager", "label": "Şube yöneticisi", "permissions": ["staff.manage","audit.view","members.register","members.cancel","members.freeze","transfers.prepare","transfers.approve","payments.view","payments.adjust","inventory.manage","hours.manage","classes.manage"] },
    { "title": "receptionist", "label": "Resepsiyon", "permissions": ["members.register","members.cancel","members.freeze","transfers.prepare"] },
    { "title": "trainer", "label": "Antrenör", "permissions": ["inventory.manage","trainer.work"] },
    { "title": "custom", "label": "Özel", "permissions": [] }
  ],
  "hints": [
    { "when_on_any": ["payments.adjust"], "when_off_all": ["payments.view"],
      "message": "{name} tahsilat düzeltebilecek ama tahsilat listesini göremeyecek. Tahsilatları görme yetkisini de açmak ister misiniz?" },
    { "when_on_any": ["members.cancel", "members.freeze"], "when_off_all": ["members.register"],
      "message": "{name} üyeleri arayıp iptal veya dondurma yapabilecek, yeni üye kaydedemeyecek." }
  ]
}
```

- Gerçek yanıtta `permissions` dizisi 17 öğeyi `number` sırasıyla, `groups` 7 grubu `order` sırasıyla içerir. Değerler bölüm 3'teki tablolardır.
- `owner_fixed`: owner'da her zaman açık olan **17 yetkinin tamamı** (`trainer.work` dahil). Yetki ekranında owner'ın satırı kilitli gösterilir ve "Antrenörlük" dahil hepsi dolu görünür.
- `templates` etkin şablonlardır (bölüm 3.3, `business_settings.permission_templates` ile geçersiz kılınabilir).

Bu uç yalnızca `401`, `403 session_inactive`, `403 account_disabled`, `403 no_active_assignment` ve `403 password_change_required` dönebilir.

---

### 6.2 Personel ve yetki

#### 6.2.1 `gym_staff_list`

- **Yetki:** owner veya `branch_id` şubesinde `staff.manage`. Owner dışı çağıranda `branch_id` zorunludur. Yalnızca `audit.view` olan kişi bu ucu çağıramaz (yalnızca işlem geçmişi sekmesini görür).
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `branch_id` | uuid | owner dışı: evet | `null` = tüm şubeler (yalnızca owner). Doluysa o şubedeki aktif görevler. |
| `search` | text | hayır | Ad veya e-posta içinde arar (büyük/küçük harf ve Türkçe karakter duyarsız). |
| `title` | text | hayır | `Title` değerlerinden biri. Kapsamdaki görevin unvanı. |
| `permission` | text | hayır | `PermissionKey`. Kapsamdaki görevinde bu yetki açık olanlar. |
| `status` | text | hayır | `StaffSummary.status` değerlerinden biri |
| `limit` | int | hayır | 1–200, varsayılan 50 |
| `cursor` | text | hayır | Önceki yanıtın `next_cursor` değeri |

**Başarılı yanıt:**

```json
{
  "items": [
    {
      "staff": {
        "id": "30000000-0000-4000-8000-000000000003",
        "name": "Ahmet Yılmaz",
        "email": "ahmet@example.com",
        "status": "active",
        "created_at": "2026-12-12T08:00:00Z"
      },
      "assignments": [
        {
          "id": "40000000-0000-4000-8000-000000000001",
          "staff_id": "30000000-0000-4000-8000-000000000003",
          "branch_id": "20000000-0000-4000-8000-000000000001",
          "branch_name": "Kadıköy",
          "title": "custom",
          "permissions": ["members.register", "members.cancel", "members.freeze"],
          "permission_count": 3,
          "fixed": false,
          "starts_on": "2026-12-12",
          "ends_on": null,
          "ended_at": null,
          "ended_by": null,
          "status": "active",
          "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
        }
      ],
      "other_assignment_count": 1
    }
  ],
  "next_cursor": null
}
```

- `assignments`: **kapsamdaki** aktif görevler (şube filtresi doluysa o şubenin görevi, `null` ise tüm aktif görevler). Owner `branch_id: null` görünümünde owner görevleri de listelenir.
- `other_assignment_count`: kapsam dışındaki aktif görev sayısı.
- Sıralama: ada göre (Türkçe sıralama), sonra `id`.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | `staff.manage` yok |
| 404 | `not_found` | Şube çağıranın işletmesinde değil |
| 422 | `branch_required` | Owner dışı çağıran `branch_id` göndermedi |
| 422 | `validation_failed` | Geçersiz `title`, `permission`, `status` veya `limit` |

#### 6.2.2 `gym_staff_detail`

- **Yetki:** owner veya kişinin en az bir aktif görevinin bulunduğu bir şubede `staff.manage`.
- **Parametre:** `staff_id` (uuid, zorunlu).

**Başarılı yanıt:**

```json
{
  "staff": {
    "id": "30000000-0000-4000-8000-000000000003",
    "name": "Ahmet Yılmaz",
    "email": "ahmet@example.com",
    "status": "active",
    "created_at": "2026-12-12T08:00:00Z"
  },
  "assignments": [
    {
      "id": "40000000-0000-4000-8000-000000000001",
      "staff_id": "30000000-0000-4000-8000-000000000003",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "title": "custom",
      "permissions": ["members.register", "members.cancel", "members.freeze"],
      "permission_count": 3,
      "fixed": false,
      "starts_on": "2026-12-12",
      "ends_on": null,
      "ended_at": null,
      "ended_by": null,
      "status": "active",
      "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
    }
  ],
  "recent_audit": [
    {
      "id": "60000000-0000-4000-8000-000000000001",
      "at": "2026-12-14T09:30:00Z",
      "actor": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" },
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "action": "staff.permissions_changed",
      "label": "Yetkiler değiştirildi",
      "target_type": "assignment",
      "target_id": "40000000-0000-4000-8000-000000000001",
      "target_label": "Ahmet Yılmaz · Kadıköy",
      "before": { "permissions": ["members.register"] },
      "after": { "permissions": ["members.register", "members.cancel", "members.freeze"] },
      "request_id": "80000000-0000-4000-8000-000000000001"
    }
  ]
}
```

- `assignments`: **ended dahil** tüm görevler, çağıranın görebildiği şubelerle sınırlı (owner hepsini görür; owner olmayan çağıran yalnızca `staff.manage` sahibi olduğu şubelerdeki görevleri görür). En yeni önce.
- `recent_audit`: kişiyi hedef alan **veya** kişinin yaptığı son en fazla 20 kayıt. Çağıranın `audit.view` yetkisi (veya owner olmak) yoksa `[]`. Daha fazlası için `gym_audit_log` (`target_id` filtresi).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | Owner değil ve kişinin hiçbir görev şubesinde `staff.manage` yok |
| 404 | `not_found` | Kişi yok veya başka işletmede |

#### 6.2.3 `gym_add_assignment`

Mevcut bir personele görev ve yetkiler verir. (Yeni personel için `staff-create` kullanılır.) Kurulum sihirbazındaki "Yönetici ata" bu ucu kullanır.

- **Yetki:** owner veya `branch_id` şubesinde `staff.manage`.
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `request_id` | uuid | evet | Bölüm 1.2 |
| `staff_id` | uuid | evet | |
| `branch_id` | uuid | evet* | *`title: "owner"` ise `null` olmalı, diğerlerinde dolu olmalı |
| `title` | text | evet | `branch_manager` \| `receptionist` \| `trainer` \| `custom` \| `owner` |
| `permissions` | text[] | evet | `PermissionKey` listesi, tekrarsız. `owner` unvanında `[]`. |
| `starts_on` | date | hayır | Varsayılan bugün (işletme saat dilimi) |
| `ends_on` | date | hayır | `starts_on` veya sonrası |

Kurallar:
- **Owner çağırıyorsa:** her şube, her unvan ve her yetki kombinasyonu geçerlidir. `title: "owner"` yalnızca owner tarafından, `branch_id: null` ve `permissions: []` ile verilebilir (GB 2.1, başka bir kişiyi owner yapma). Owner görevinde yetki listesi verilemez.
- **Owner olmayan (`staff.manage` sahibi) çağırıyorsa:**
  - `title` yalnızca `receptionist` veya `trainer` olabilir, aksi halde `422 invalid_title`.
  - `permissions` seçilen unvanın **etkin şablonuyla birebir aynı** olmalı, aksi halde `422 template_required`.
  - Şablondaki her yetkiye çağıranın kendisi **o şubede** sahip olmalı, aksi halde `403 cannot_grant`.
  - Yalnızca kendi şubesine ekleyebilir.
- Kişinin aynı şubede zaten aktif (veya `scheduled`) görevi varsa `409 assignment_exists`. Görev değişikliği için önce `gym_end_assignment`, ya da yetki değişikliği için `gym_set_staff_permissions`.
- Kişi başka bir işletmedeyse `404 not_found`.

**Başarılı yanıt** (`200`): `Assignment`:

```json
{
  "id": "40000000-0000-4000-8000-000000000003",
  "staff_id": "30000000-0000-4000-8000-000000000004",
  "branch_id": "20000000-0000-4000-8000-000000000002",
  "branch_name": "Ataşehir",
  "title": "trainer",
  "permissions": ["inventory.manage", "trainer.work"],
  "permission_count": 2,
  "fixed": false,
  "starts_on": "2026-12-14",
  "ends_on": null,
  "ended_at": null,
  "ended_by": null,
  "status": "active",
  "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
}
```

Audit: `staff.assignment_added` (owner görevinde ek olarak `staff.owner_granted`).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | `staff.manage` yok |
| 403 | `owner_only` | Owner olmayan çağıran `title: "owner"` gönderdi |
| 403 | `cannot_grant` | Şablondaki yetkiye çağıranın kendisi sahip değil |
| 404 | `not_found` | Kişi veya şube yok / çağıranın kapsamında değil |
| 409 | `assignment_exists` | Aynı kişi ve şube için aktif görev var |
| 422 | `invalid_title` | Owner olmayan çağıran izin verilmeyen unvan gönderdi |
| 422 | `template_required` | Owner olmayan çağıran şablon dışı yetki gönderdi |
| 422 | `invalid_permission` | Bilinmeyen veya tekrar eden anahtar; `owner` görevinde `permissions` boş değil |
| 422 | `invalid_dates` | `ends_on < starts_on` |
| 422 | `validation_failed` | `branch_id` / `title` uyumsuzluğu, pasif şube |

#### 6.2.4 `gym_end_assignment`

Görevi sona erdirir. Kayıt silinmez.

- **Yetki:** owner veya görevin şubesinde `staff.manage`. Owner olmayan çağıran **owner veya `branch_manager` unvanlı** görevi sonlandıramaz (`403 protected_target`).
- **Parametreler:** `request_id` (uuid, zorunlu), `assignment_id` (uuid, zorunlu).

**Başarılı yanıt:**

```json
{
  "assignment": {
    "id": "40000000-0000-4000-8000-000000000003",
    "staff_id": "30000000-0000-4000-8000-000000000004",
    "branch_id": "20000000-0000-4000-8000-000000000002",
    "branch_name": "Ataşehir",
    "title": "trainer",
    "permissions": ["inventory.manage", "trainer.work"],
    "permission_count": 2,
    "fixed": false,
    "starts_on": "2026-12-14",
    "ends_on": null,
    "ended_at": "2026-12-14T10:00:00Z",
    "ended_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" },
    "status": "ended",
    "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
  },
  "staff_status": "inactive"
}
```

- `staff_status`: işlem sonrasında kişinin `StaffSummary.status` değeri (başka aktif görevi kalmadıysa `inactive`).
- Görev bittiği anda sunucu o şubede kişinin tüm isteklerini reddeder (açık formlar dahil). Bitmiş göreve tekrar çağrı `request_id` aynıysa aynı sonucu, değilse `422 validation_failed` (`already_ended`) döner.
- Audit: `staff.assignment_ended`.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | `staff.manage` yok |
| 403 | `protected_target` | Owner olmayan çağıran, owner veya `branch_manager` unvanlı görevi hedefledi |
| 404 | `not_found` | Görev yok / çağıranın kapsamında değil |
| 422 | `last_owner` | Son aktif owner görevi |
| 422 | `validation_failed` | Görev zaten bitmiş (`details`: `already_ended`) |

#### 6.2.5 `gym_set_staff_permissions`

Seçilen görevlerin yetkilerini verilen listeye **eşitler** (listede olmayan yetki kapanır, olan açılır). Yetki ekranının kaydet düğmesidir. "Tüm şubelerinde aynı" açıkken `branch_ids` kişinin tüm aktif görev şubeleridir.

- **Yetki:** yalnızca owner.
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `request_id` | uuid | evet | |
| `staff_id` | uuid | evet | |
| `branch_ids` | uuid[] | evet | En az 1. Her biri için kişinin o şubede aktif görevi olmalı. |
| `permissions` | text[] | evet | İstenen **tam** yetki listesi, tekrarsız, boş olabilir. |

Kurallar: Çağıranın kendi yetkileri değiştirilemez (`403 self_change_forbidden`); bu kural owner için de geçerlidir. Owner zaten 17 yetkinin tamamına sahip olduğu için ayrı bir istisna gerekmez. Owner görevi (`fixed: true`) düzenlenemez (`422 owner_assignment_fixed`). `permissions` içinde yalnızca katalogdaki anahtarlar olabilir.

**Başarılı yanıt:**

```json
{
  "staff_id": "30000000-0000-4000-8000-000000000003",
  "assignments": [
    {
      "assignment_id": "40000000-0000-4000-8000-000000000001",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "permissions": ["members.register", "members.cancel", "members.freeze", "payments.view"],
      "permission_count": 4,
      "added": ["payments.view"],
      "removed": []
    }
  ]
}
```

- Hiçbir şey değişmediyse `added` ve `removed` boştur ve audit kaydı yazılmaz.
- Değişen her görev için bir `staff.permissions_changed` audit kaydı ve kişiye bir `permissions_updated` bildirimi yazılır.
- Tüm görevler tek işlemde uygulanır; biri hata verirse hiçbiri uygulanmaz.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 403 | `self_change_forbidden` | `staff_id` çağıranın kendisi |
| 404 | `not_found` | Kişi yok veya `branch_ids` içindeki bir şubede aktif görevi yok (`details`: şube kimliği) |
| 422 | `owner_assignment_fixed` | Hedef görev owner görevi |
| 422 | `invalid_permission` | Bilinmeyen veya tekrar eden anahtar |
| 422 | `validation_failed` | `branch_ids` boş |

#### 6.2.6 `gym_permission_matrix`

"Yetki tablosu" görünümü: seçili şubede kişi × yetki.

- **Yetki:** yalnızca owner.
- **Parametre:** `branch_id` (uuid, zorunlu).

**Başarılı yanıt:**

```json
{
  "branch": { "id": "20000000-0000-4000-8000-000000000001", "name": "Kadıköy" },
  "columns": ["staff.manage","audit.view","members.register","members.cancel","members.freeze","transfers.prepare","transfers.approve","payments.view","payments.adjust","inventory.manage","hours.manage","content.manage","prices.manage","classes.manage","reports.branch","trainer.work","data.export"],
  "rows": [
    {
      "staff_id": "30000000-0000-4000-8000-000000000003",
      "name": "Ahmet Yılmaz",
      "email": "ahmet@example.com",
      "assignment_id": "40000000-0000-4000-8000-000000000001",
      "title": "custom",
      "fixed": false,
      "permissions": ["members.register", "members.cancel", "members.freeze"],
      "permission_count": 3
    },
    {
      "staff_id": "30000000-0000-4000-8000-000000000001",
      "name": "Buğra Topal",
      "email": "bugra@example.com",
      "assignment_id": "40000000-0000-4000-8000-000000000009",
      "title": "owner",
      "fixed": true,
      "permissions": ["staff.manage","audit.view","members.register","members.cancel","members.freeze","transfers.prepare","transfers.approve","payments.view","payments.adjust","inventory.manage","hours.manage","content.manage","prices.manage","classes.manage","reports.branch","trainer.work","data.export"],
      "permission_count": 17
    }
  ]
}
```

- `columns` her zaman katalogdaki 17 anahtardır (numara sırası).
- Satırlar: şubede aktif görevi olan kişiler **ve** owner'lar (`fixed: true`, düzenlenemez; 17 yetkinin hepsi dolu). Ada göre sıralı.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 404 | `not_found` | Şube yok |

---

### 6.3 Şubeler, kurulum ve ayarlar

#### 6.3.1 `gym_branch_list`

- **Yetki:** yalnızca owner.
- **Parametre:** `include_inactive` (boolean, hayır, varsayılan `true`).

**Başarılı yanıt:**

```json
{
  "branches": [
    {
      "id": "20000000-0000-4000-8000-000000000001",
      "business_id": "10000000-0000-4000-8000-000000000001",
      "name": "Kadıköy",
      "address": "Caferağa Mah. Moda Cad. 12, Kadıköy",
      "timezone": "Europe/Istanbul",
      "status": "active",
      "created_at": "2026-12-11T10:00:00Z",
      "managers": [ { "staff_id": "30000000-0000-4000-8000-000000000003", "name": "Ahmet Yılmaz" } ],
      "owner_managed": false,
      "staff_count": 4,
      "active_member_count": 120
    }
  ]
}
```

Ada göre sıralı. Hatalar: `403 owner_only`.

#### 6.3.2 `gym_save_branch`

Şube oluşturur veya günceller.

- **Yetki:** yalnızca owner.
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `request_id` | uuid | evet | |
| `branch_id` | uuid | hayır | `null` = yeni şube. Doluysa o şubeyi günceller. |
| `name` | text | evet | 1–80 karakter, kırpılmış |
| `address` | text | hayır | En çok 200 karakter, `null` olabilir |
| `timezone` | text | hayır | Geçerli IANA adı. Boşsa işletmenin `default_timezone` değeri. |

Durum bu uçla değiştirilmez (`gym_set_branch_status`). Yeni şube `active` açılır.

**Başarılı yanıt:** `Branch` (bölüm 2.1). Yeni şubede `managers: []`, `owner_managed: true`, `staff_count: 0`, `active_member_count: 0`.

Audit: `branch.created` veya `branch.updated` (`before` / `after` yalnızca değişen alanlar).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 404 | `not_found` | `branch_id` dolu ama şube yok |
| 422 | `validation_failed` | `name` boş veya uzun (`details`: `name`), `timezone` geçersiz (`details`: `timezone`), `address` uzun |

#### 6.3.3 `gym_set_branch_status`

Şubeyi pasife alır veya yeniden aktif eder. Pasife alma, şubedeki **tüm aktif görevleri** sona erdirir. Etkiyi önceden görmek için `dry_run` kullanılır.

- **Yetki:** yalnızca owner.
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `request_id` | uuid | evet | |
| `branch_id` | uuid | evet | |
| `status` | text | evet | `active` \| `inactive` |
| `dry_run` | boolean | hayır | Varsayılan `false`. `true` ise hiçbir şey değişmez, yalnızca `impact` döner. `request_id` tüketilmez. |

**Başarılı yanıt:**

```json
{
  "applied": false,
  "branch": {
    "id": "20000000-0000-4000-8000-000000000003",
    "business_id": "10000000-0000-4000-8000-000000000001",
    "name": "Beşiktaş",
    "address": null,
    "timezone": "Europe/Istanbul",
    "status": "active",
    "created_at": "2026-12-11T10:00:00Z",
    "managers": [],
    "owner_managed": true,
    "staff_count": 3,
    "active_member_count": 40
  },
  "impact": {
    "active_assignments": 3,
    "staff_affected": 3,
    "staff_left_without_assignment": 1,
    "active_members": 40
  }
}
```

- `applied`: `dry_run: true` iken `false`; gerçek çağrıda `true` ve `branch.status` yeni durumdur.
- `impact`: pasife alırken etkilenenler (aktif görev sayısı, etkilenen kişi, başka görevi kalmayıp pasif olacak kişi, aktif üye sayısı). Aktif etme `impact`'ı bütün sayılarıyla `0` döner.
- Pasife alma: `staff.assignment_ended` kaydı (her görev için), `branch.deactivated` kaydı. Yeniden aktif etme, sona eren görevleri **geri getirmez** (AS-18) ve `branch.activated` yazar.
- Zaten istenen durumdaysa değişiklik yapılmaz, `applied: true` ve `impact` sıfır döner.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 404 | `not_found` | Şube yok |
| 422 | `last_active_branch` | İşletmenin son aktif şubesi pasife alınıyor |
| 422 | `validation_failed` | `status` geçersiz |

#### 6.3.4 `gym_setup_state`

Kurulum durumu. Hiçbir ilerleme **saklanmaz**: yanıt her çağrıda işletme ve şube verisinden türetilir. Zorunlu kısım yalnızca iki şeydir: **işletme adı dolu** ve **en az bir aktif şube**. Tam ekran kurulum sihirbazı yalnızca `completed: false` iken Dashboard yerine açılır ve yalnızca bu zorunlu adımları içerir.

- **Yetki:** yalnızca owner.
- **Parametre:** yok (`{}`).

**Başarılı yanıt:**

```json
{
  "business": { "id": "10000000-0000-4000-8000-000000000001", "name": "Infinity Gym" },
  "completed": true,
  "current_step": "done",
  "active_branch_count": 2,
  "branches": [
    { "id": "20000000-0000-4000-8000-000000000001", "name": "Kadıköy", "manager_count": 1, "owner_managed": false },
    { "id": "20000000-0000-4000-8000-000000000002", "name": "Ataşehir", "manager_count": 0, "owner_managed": true }
  ],
  "optional": {
    "managers": { "branches_without_manager": 1 },
    "team": { "has_staff_besides_owner": true }
  }
}
```

- `completed`: `business.name` boş değil **ve** `active_branch_count >= 1`.
- `current_step`: `business_info` (işletme adı boş), `branches` (ad dolu ama aktif şube yok) veya `done`.
- `branches`: yalnızca aktif şubeler. `manager_count`: şubede aktif **Şube yöneticisi unvanlı** görev sayısı. `owner_managed`: `manager_count` sıfırsa `true`.
- `optional.managers.branches_without_manager`: yöneticisi olmayan aktif şube sayısı. `optional.team.has_staff_besides_owner`: owner dışında aktif görevi olan en az bir kişi var mı.
- `managers` ve `team` adımları **isteğe bağlıdır ve saklanmaz**. Arayüz bunları sihirbazda zorlamaz; kurulum tamamlandıktan sonra Dashboard'da bir **"Kurulumu tamamla"** kartı olarak gösterir. Kart `optional` bilgisinden türetilir: `branches_without_manager > 0` veya `has_staff_besides_owner: false` ise görünür. Tek şubeli işletmede yöneticisiz şube normaldir (GB 3.6), bu yüzden `active_branch_count == 1` iken arayüz yalnızca ekip kısmına bakar. Kartın kapatılması sunucuda saklanmaz.
- Mevcut işletme (örneğin staging'deki "Infinity Gym" ve "Merkez Şube") adı dolu ve aktif şubesi olduğu için kendiliğinden `completed: true` döner; ayrı bir işaretleme gerekmez ve owner kurulum ekranını görmez.

Hatalar: `403 owner_only`.

#### 6.3.5 `gym_business_settings`

- **Yetki:** tüm personel. Owner `scope: "full"`, diğerleri `scope: "basic"` yanıt alır (bölüm 2.6).
- **Parametre:** yok (`{}`).

**Başarılı yanıt (`basic`, örneğin resepsiyon):**

```json
{
  "scope": "basic",
  "business_id": "10000000-0000-4000-8000-000000000001",
  "name": "Infinity Gym",
  "logo_url": null,
  "currency": "TRY",
  "default_timezone": "Europe/Istanbul",
  "lock_timeout_minutes": 10,
  "required_member_fields": [],
  "duplicate_check_fields": ["phone", "name_birth_date"],
  "kvkk_notice_version": 0
}
```

`full` yanıt bölüm 2.6'daki örnektir.

#### 6.3.6 `gym_save_business_settings`

Kısmi güncelleme: yalnızca `changes` içinde gelen anahtarlar değişir.

- **Yetki:** yalnızca owner.
- **Parametreler:** `request_id` (uuid, zorunlu), `changes` (nesne, zorunlu, en az bir anahtar).

`changes` anahtarları ve sınırları:

| Anahtar | Tip | Sınır |
| --- | --- | --- |
| `name` | text | 1–80 karakter |
| `logo_url` | text \| null | `https://` ile başlayan adres, en çok 500 karakter (AS-6) |
| `currency` | text | 3 büyük harf (ISO 4217) |
| `default_timezone` | text | Geçerli IANA adı |
| `lock_timeout_minutes` | int | 1–240 (önerilen sınır, AS-7) |
| `temp_password_valid_hours` | int | 1–720 (önerilen sınır, AS-7) |
| `required_member_fields` | text[] | `email`, `birth_date`, `gender`, `emergency_contact`, `source_member_no` değerlerinden, tekrarsız |
| `duplicate_check_fields` | text[] | `phone`, `name_birth_date` değerlerinden, en az bir tane |
| `kvkk_notice_text` | text | En çok 20000 karakter. Değişince `kvkk_notice_version` 1 artar. |
| `anonymize_after_days` | int \| null | 30 veya üzeri; `null` = tanımlı değil |
| `permission_templates` | nesne | Anahtarlar `branch_manager`, `receptionist`, `trainer`. Değerler `PermissionKey[]`. Şablon değişikliği **mevcut personeli etkilemez**. |

**İstek örneği:**

```json
{
  "request_id": "80000000-0000-4000-8000-000000000002",
  "changes": { "lock_timeout_minutes": 5 }
}
```

**Başarılı yanıt:** güncellenmiş tam `BusinessSettings` (`scope: "full"`).

Audit: `settings.changed` (yalnızca değişen anahtarlar, `kvkk_notice_text` için versiyon farkı).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 422 | `validation_failed` | Bilinmeyen anahtar, sınır dışı değer (`details`: `anahtar: sebep`) |
| 422 | `invalid_permission` | `permission_templates` içinde bilinmeyen yetki anahtarı |

---

### 6.4 Dashboard, geçmiş, arama ve bildirim

#### 6.4.1 `gym_dashboard`

Yalnızca 1. aşamada hesaplanabilen kartları döner. Her kart, çağıranın yetkisi yoksa yanıtta **hiç bulunmaz** (hata değildir). Hiçbir kart yoksa `cards` boş nesnedir.

- **Yetki:** tüm personel (kartlar yetkiye göre).
- **Parametre:** `branch_id` (uuid). `null` yalnızca owner'da "Tüm şubeler" görünümüdür; owner dışı çağıranda `422 branch_required`.

**Başarılı yanıt** (owner, tek şube seçili):

```json
{
  "branch_id": "20000000-0000-4000-8000-000000000001",
  "cards": {
    "staff_summary": {
      "total": 4,
      "by_title": { "branch_manager": 1, "receptionist": 1, "trainer": 1, "custom": 1 }
    },
    "members_summary": { "active": 118, "expired": 12, "total": 130 },
    "trainer_summary": { "assigned_members": 9, "awaiting_program": 2 },
    "recent_audit": [
      {
        "id": "60000000-0000-4000-8000-000000000001",
        "at": "2026-12-14T09:30:00Z",
        "actor": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" },
        "branch_id": "20000000-0000-4000-8000-000000000001",
        "branch_name": "Kadıköy",
        "action": "staff.permissions_changed",
        "label": "Yetkiler değiştirildi",
        "target_type": "assignment",
        "target_id": "40000000-0000-4000-8000-000000000001",
        "target_label": "Ahmet Yılmaz · Kadıköy",
        "before": { "permissions": ["members.register"] },
        "after": { "permissions": ["members.register", "members.cancel", "members.freeze"] },
        "request_id": "80000000-0000-4000-8000-000000000001"
      }
    ]
  }
}
```

Kartlar, kimin görebildiği ve hesaplama (GB 5.1, 1. aşama satırları):

| Anahtar | Kim görür | İçerik |
| --- | --- | --- |
| `staff_summary` | Owner, `staff.manage` | `total`: şubede aktif görevi olan kişi sayısı. `by_title`: unvana göre dağılım (owner dahil değil). |
| `members_summary` | Owner, `members.register` | `active` / `expired`: üyelik bitiş tarihine göre, `gym_staff_home` ile aynı kural (`expires_on` bugünden önceyse `expired`). `total`: ikisinin toplamı. |
| `trainer_summary` | `trainer.work` (owner dahil) | `assigned_members`: çağıranın aktif atandığı üye sayısı. `awaiting_program`: bunlardan hiç antrenör programı yayımlanmamış olanlar. |
| `recent_audit` | Owner, `audit.view` | Son 10 `AuditEntry`. Bu şubeyle sınırlı (owner `null` görünümünde tüm şubeler). |
| `branches_overview` | Yalnızca owner ve `branch_id: null` | `Branch[]` (bölüm 2.1), yalnızca aktif şubeler. Arayüz yalnızca çok şubeli işletmede gösterir. |

`trainer_summary` herkeste (owner dahil) çağıranın kendi aktif atamalarıyla hesaplanır. Owner'da `assigned_members` genellikle `0` olur; arayüz bu durumda kartı gizleyebilir. Bu şubede aktif görevi olmayan atamalar sayılmaz.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 404 | `not_found` | Şube yok / çağıranın kapsamında değil |
| 422 | `branch_required` | Owner dışı çağıran `branch_id: null` gönderdi |

#### 6.4.2 `gym_audit_log`

- **Yetki:** owner (her şube ve `null`) veya `branch_id` şubesinde `audit.view`. Owner dışı çağıranda `branch_id` zorunludur ve yalnızca o şubenin kayıtları döner. `branch_id: null` kayıtları (örneğin `settings.changed`) yalnızca owner görür.
- **Parametreler:**

| Ad | Tip | Zorunlu | Açıklama |
| --- | --- | :-: | --- |
| `branch_id` | uuid | owner dışı: evet | `null` = tüm şubeler ve işletme geneli (owner) |
| `actor_id` | uuid | hayır | İşlemi yapan kişi |
| `action` | text | hayır | Tam anahtar (`member.cancelled`) veya nokta ile biten önek (`staff.`) |
| `target_type` | text | hayır | Bölüm 4'teki `target_type` değerleri |
| `target_id` | uuid | hayır | Örneğin kişi detayındaki "bu kişiye ait geçmiş" için |
| `from` | timestamptz | hayır | Dahil |
| `to` | timestamptz | hayır | Hariç |
| `limit` | int | hayır | 1–100, varsayılan 50 |
| `cursor` | text | hayır | Önceki yanıtın `next_cursor` değeri |

**Başarılı yanıt:**

```json
{
  "items": [
    {
      "id": "60000000-0000-4000-8000-000000000001",
      "at": "2026-12-14T09:30:00Z",
      "actor": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" },
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "action": "staff.permissions_changed",
      "label": "Yetkiler değiştirildi",
      "target_type": "assignment",
      "target_id": "40000000-0000-4000-8000-000000000001",
      "target_label": "Ahmet Yılmaz · Kadıköy",
      "before": { "permissions": ["members.register"] },
      "after": { "permissions": ["members.register", "members.cancel", "members.freeze"] },
      "request_id": "80000000-0000-4000-8000-000000000001"
    }
  ],
  "next_cursor": "eyJhdCI6IjIwMjYtMTItMTRUMDk6MzA6MDBaIiwiaWQiOiI2MDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEifQ"
}
```

- Sıralama: `at` azalan, sonra `id` azalan.
- `target_label` okuma anında çözülür (bölüm 2.4).
- `target_id` filtresi o kimliği hedef alan kayıtları döner. Kişi detayı `target_id` (kişi) ile birlikte çağıran kayıtlar için ayrıca `actor_id` ile çağrılır.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | Owner değil ve `branch_id` şubesinde `audit.view` yok |
| 404 | `not_found` | Şube yok / çağıranın kapsamında değil |
| 422 | `branch_required` | Owner dışı çağıran `branch_id` göndermedi |
| 422 | `validation_failed` | Geçersiz `action`, `target_type`, `from`/`to` veya `limit` |

#### 6.4.3 `gym_search`

Üst bardaki genel arama. Seçili şube kapsamında ve çağıranın yetkisiyle sınırlıdır.

- **Yetki:** tüm personel. Sonuçlar şöyle sınırlanır (AS-9):
  - `members.register`, `members.cancel` veya `members.freeze` (ya da owner) → şubenin tüm üyeleri.
  - Yalnızca `trainer.work` → yalnızca çağıranın aktif atandığı üyeler.
  - İkisi de yok → `members: []`.
  - `staff.manage` (veya owner) → personel de aranır, aksi halde `staff: []`.
- **Parametreler:** `branch_id` (uuid; `null` yalnızca owner'da tüm şubeler), `term` (text, zorunlu, kırpılmış en az 2 karakter).

**Başarılı yanıt:**

```json
{
  "members": [
    {
      "id": "50000000-0000-4000-8000-000000000001",
      "name": "Deniz Aydın",
      "status": "active",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "trainer_name": "Mehmet Kaya"
    }
  ],
  "staff": [
    {
      "id": "30000000-0000-4000-8000-000000000003",
      "name": "Ahmet Yılmaz",
      "email": "ahmet@example.com",
      "status": "active"
    }
  ]
}
```

- Toplam en çok 20 sonuç (üyeler önce, personel kalan sayıda). Ada göre sıralı, Türkçe karakter ve büyük/küçük harf duyarsız eşleşme.
- 1. aşamada yalnızca **ad** üzerinde aranır. Telefon ve üye numarası 2. aşamada eklenir (yanıt biçimi aynı kalır).
- `status` (üye): `active` | `expired` (bugünkü kurala göre).
- `trainer_name` atanmış antrenör yoksa `null`.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 404 | `not_found` | Şube yok / çağıranın kapsamında değil |
| 422 | `term_too_short` | `term` 2 karakterden kısa |
| 422 | `branch_required` | Owner dışı çağıran `branch_id: null` gönderdi |

#### 6.4.4 `gym_notifications`

- **Yetki:** tüm personel. Yalnızca çağıranın kendi bildirimleri.
- **Parametreler:** `unread_only` (boolean, varsayılan `false`), `limit` (int, 1–100, varsayılan 30), `cursor` (text).

**Başarılı yanıt:**

```json
{
  "unread_count": 1,
  "items": [
    {
      "id": "70000000-0000-4000-8000-000000000001",
      "type": "permissions_updated",
      "created_at": "2026-12-14T09:30:00Z",
      "read_at": null,
      "title": "Yetkileriniz güncellendi",
      "body": "Üyelik iptali eklendi.",
      "route": "#/hesabim",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "target": { "type": "assignment", "id": "40000000-0000-4000-8000-000000000001" }
    }
  ],
  "next_cursor": null
}
```

`unread_count` listeden bağımsız, tüm okunmamışların sayısıdır. Sıralama: `created_at` azalan. Panel sayfa açılışında ve 60 saniyede bir çağırır.

#### 6.4.5 `gym_mark_notifications_read`

- **Yetki:** tüm personel, yalnızca kendi bildirimleri.
- **Parametre:** `ids` (uuid[], hayır). `null` veya boş = çağıranın tüm okunmamışları.

**Başarılı yanıt:**

```json
{ "marked": 1, "unread_count": 0 }
```

Başkasına ait veya olmayan kimlikler **sessizce yok sayılır** (hata dönmez, `marked`'a eklenmez). Zaten okunmuş olanlar tekrar işaretlenmez. İşlem idempotenttir, `request_id` gerekmez, audit yazılmaz.

---

### 6.5 Edge Function'lar

Üçü de `POST {SUPABASE_URL}/functions/v1/<ad>` çağrısıdır ve bölüm 1.1'deki başlıkları kullanır. Başarı ve hata gövdesi bölüm 1.4'teki biçimdedir. Yetki kararı veritabanı fonksiyonunda verilir. Service-role anahtarı yalnızca fonksiyon ortamındadır, hiçbir yanıtta ve günlükte görünmez.

**Geçici şifre ilkesi (AS-5):** `temp_password` en az 10 karakter olmalı, Supabase Auth parola ilkesini karşılamalıdır. Aksi halde `422 weak_password`. Şifre yanıtlarda ve audit kayıtlarında **hiçbir zaman** dönmez, yalnızca istemci bilir.

#### 6.5.1 `staff-create`

Yeni personel hesabı, görevleri ve yetkileri **tek işlemde** oluşturur. Bir adım hata verirse önceki adımlar geri alınır (açılan Auth kullanıcısı silinir).

- **Yetki:** owner veya **her** hedef şubede `staff.manage`. Owner dışı çağıran için `gym_add_assignment` kuralları (bölüm 6.2.3) her görev için geçerlidir.
- **İstek gövdesi:**

```json
{
  "request_id": "80000000-0000-4000-8000-000000000003",
  "name": "Mehmet Kaya",
  "email": "mehmet@example.com",
  "temp_password": "Gecici-Sifre-2026!",
  "assignments": [
    {
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "title": "trainer",
      "permissions": ["inventory.manage", "trainer.work"],
      "starts_on": "2026-12-15",
      "ends_on": null
    }
  ]
}
```

| Alan | Tip | Zorunlu | Sınır |
| --- | --- | :-: | --- |
| `request_id` | uuid | evet | |
| `name` | text | evet | 1–80 karakter |
| `email` | text | evet | Geçerli e-posta, en çok 254 karakter. Küçük harfe çevrilip kırpılır. |
| `temp_password` | text | evet | Bölüm 6.5 ilkesi |
| `assignments` | nesne[] | evet | 1–10 öğe. Her öğe `gym_add_assignment` parametreleridir (`staff_id` ve `request_id` hariç). Aynı şubeye iki öğe konulamaz. |

**Başarılı yanıt** (`201`):

```json
{
  "staff": {
    "id": "30000000-0000-4000-8000-000000000004",
    "name": "Mehmet Kaya",
    "email": "mehmet@example.com",
    "status": "must_change_password",
    "created_at": "2026-12-14T10:00:00Z"
  },
  "assignments": [
    {
      "id": "40000000-0000-4000-8000-000000000004",
      "staff_id": "30000000-0000-4000-8000-000000000004",
      "branch_id": "20000000-0000-4000-8000-000000000001",
      "branch_name": "Kadıköy",
      "title": "trainer",
      "permissions": ["inventory.manage", "trainer.work"],
      "permission_count": 2,
      "fixed": false,
      "starts_on": "2026-12-15",
      "ends_on": null,
      "ended_at": null,
      "ended_by": null,
      "status": "scheduled",
      "granted_by": { "id": "30000000-0000-4000-8000-000000000001", "name": "Buğra Topal" }
    }
  ],
  "temp_password_expires_at": "2026-12-17T10:00:00Z"
}
```

- Hesap `email_confirm: true` ile açılır, `must_change_password` açıktır. E-posta gönderilmez.
- `temp_password_expires_at` = şimdi + `temp_password_valid_hours` (varsayılan 72 saat).
- Aynı `request_id` ve aynı içerikle tekrar çağrı **`200`** ve aynı gövdeyi döner, ikinci hesap açılmaz.
- Audit: `staff.created` ve her görev için `staff.assignment_added` (owner görevinde ek olarak `staff.owner_granted`).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | Hedef şubelerden birinde `staff.manage` yok |
| 403 | `owner_only` | Owner olmayan çağıran `owner` unvanı gönderdi |
| 403 | `cannot_grant` | Şablondaki yetkiye çağıranın kendisi sahip değil |
| 404 | `not_found` | Şube yok / çağıranın kapsamında değil |
| 409 | `email_in_use_staff` | E-posta bir personele ait |
| 409 | `email_in_use_member` | E-posta bir üye hesabına ait |
| 409 | `request_id_conflict` | Aynı `request_id` farklı içerikle |
| 422 | `weak_password` | Geçici şifre ilkeyi karşılamıyor |
| 422 | `invalid_title`, `template_required`, `invalid_permission`, `invalid_dates` | Bölüm 6.2.3 ile aynı |
| 422 | `validation_failed` | `name`, `email` veya `assignments` (boş, 10'dan fazla, şube tekrarı) geçersiz |

#### 6.5.2 `staff-reset-password`

Geçici şifre atar, `must_change_password` bayrağını açar ve kişinin **tüm oturumlarını sonlandırır**.

- **Yetki:** owner veya kişinin bir aktif görev şubesinde `staff.manage`. Owner olmayan çağıran owner veya `branch_manager` unvanlı kişinin şifresini sıfırlayamaz (`403 protected_target`). Kendi şifresi için kullanılamaz (`403 self_change_forbidden`).
- **İstek gövdesi:**

```json
{
  "request_id": "80000000-0000-4000-8000-000000000004",
  "staff_id": "30000000-0000-4000-8000-000000000004",
  "temp_password": "Yeni-Gecici-2026!"
}
```

**Başarılı yanıt** (`200`):

```json
{
  "staff_id": "30000000-0000-4000-8000-000000000004",
  "status": "must_change_password",
  "temp_password_expires_at": "2026-12-17T11:00:00Z",
  "sessions_revoked": true
}
```

Audit: `staff.password_reset`.

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `permission_denied` | `staff.manage` yok |
| 403 | `protected_target` | Hedef owner veya `branch_manager` unvanlı (çağıran owner değil) |
| 403 | `self_change_forbidden` | Hedef çağıranın kendisi |
| 404 | `not_found` | Kişi yok / çağıranın kapsamında değil |
| 409 | `request_id_conflict` | Aynı `request_id` farklı içerikle |
| 422 | `weak_password` | İlkeyi karşılamıyor |

#### 6.5.3 `staff-disable`

Hesabı tamamen devre dışı bırakır: Auth'ta ban uygulanır ve oturumlar iptal edilir. Görev kayıtlarına dokunulmaz (hesap kapalı olduğu için yetki zaten kullanılamaz).

- **Yetki:** yalnızca owner.
- **İstek gövdesi:**

```json
{
  "request_id": "80000000-0000-4000-8000-000000000005",
  "staff_id": "30000000-0000-4000-8000-000000000004"
}
```

**Başarılı yanıt** (`200`):

```json
{
  "staff_id": "30000000-0000-4000-8000-000000000004",
  "status": "disabled",
  "sessions_revoked": true
}
```

Audit: `staff.disabled`. Geri açma ucu bu sürümde yoktur (AS-10).

| HTTP | `message` | Ne zaman |
| :-: | --- | --- |
| 403 | `owner_only` | Çağıran owner değil |
| 403 | `self_change_forbidden` | Hedef çağıranın kendisi |
| 404 | `not_found` | Kişi yok / başka işletmede |
| 409 | `request_id_conflict` | Aynı `request_id` farklı içerikle |
| 422 | `last_owner` | Hedef son aktif owner |

---

## 7. Korunan mevcut uçlar

Aşağıdaki fonksiyonlar `InfinityGym/supabase/migrations/` altında bugün tanımlıdır. Android uygulaması ve mevcut web paneli bunları kullanır. **1. aşamada imzaları, yanıt biçimleri ve hata davranışları değişmez** (görev listesi, ortak kural 4). **Tek istisna `gym_staff_home`'dur:** opsiyonel bir `branch` parametresi alır (bölüm 7.1). Yeni yetki modeline geçişte (B1.2) yalnızca içerideki yetki kontrolü değişir; dışarıdan görünen sözleşme aynı kalır.

### 7.1 Personel uçları (web paneli kullanır)

| Fonksiyon | Parametreler | Yanıt |
| --- | --- | --- |
| `gym_staff_home(branch uuid default null)` | `branch` uuid, opsiyonel (aşağıya bakın). `{}` ile çağrı bugünkü gibi çalışır. | `{ "role": "manager"\|"trainer", "name", "branch", "members": [{ "id", "name", "status": "active"\|"expired", "expires_on", "trainer" }], "catalog": [{ "id", "name", "source_name", "equipment", "target", "tracking_modes" }] }`. `catalog` yalnızca `role: "trainer"` için dolu, aksi halde `[]`. |
| `gym_trainer_member(member uuid)` | `member` | `{ "program": ProgramDocument\|null, "performance": [{ "date", "exercise", "set", "reps", "weight_kg" }] }`. Yalnızca **antrenör kaynaklı** son program döner. `performance` son 30 seansın setleridir. |
| `gym_publish_program(member, request_id, expected_version, program_title, exercises)` | `member` uuid, `request_id` uuid, `expected_version` uuid\|null, `program_title` text (1–80), `exercises` jsonb dizi (1–10 öğe: `{ "exercise_id", "sets" 1–10, "reps" 1–100 }`) | `ProgramDocument` |

**`gym_staff_home` `branch` parametresi:**
- Verilmezse çağıranın aktif görevli olduğu **ilk şube** döner (sıralama B1.2'de netleşir, öneri: şube adına göre; owner için işletmenin ilk aktif şubesi). Verilirse o şubenin kapsamı döner (üye listesi, `branch` adı ve antrenör için `catalog`).
- Owner olmayan çağıranın o şubede aktif görevi yoksa veya şube yoksa `403 Staff access required` döner (şubenin var olup olmadığı sızdırılmaz).
- Yanıt biçimi **aynı kalır**; şube kimliği eklenmez. İstemci şube kimliğini `gym_staff_context.branches` içinden alıp `branch` olarak gönderir.
- **B1.2'nin onay gerektiren adımı:** PostgREST'te aşırı yükleme çakışmasını önlemek için bugünkü sıfır argümanlı `gym_staff_home()` **düşürülür** ve `gym_staff_home(branch uuid default null)` olarak tek imzalı yeniden tanımlanır (iki fonksiyon yan yana bırakılmaz). Bu, mevcut bir fonksiyonu yeniden tanımlamak olduğu için proje sahibinin onayı olmadan uygulanmaz (görev listesi, ortak kural 1). `execute` izni `authenticated` için yeniden verilir ve `public`, `anon` için geri alınır.

`ProgramDocument`:

```json
{
  "id": "…uuid…",
  "title": "Temel Kuvvet",
  "published_at": "2026-12-07T09:00:00Z",
  "exercises": [ { "id": "goblet-squat", "name": "Goblet Squat", "sets": 3, "reps": 8 } ]
}
```

(Program yoksa `null`.) `exercises[].name` yayın anındaki ad görüntüsüdür.

### 7.2 Üye uçları (yalnızca Android, web çağırmaz)

| Fonksiyon | Parametreler | Yanıt |
| --- | --- | --- |
| `gym_member_home()` | yok | `{ "name", "personal": ProgramDocument\|null, "trainer": ProgramDocument\|null, "followed": ProgramDocument\|null }` |
| `gym_follow_program(version_id uuid)` | `version_id` | boş (`void`) |
| `gym_save_performance(request_id, version_id, session_date, results)` | uuid, uuid, date, jsonb dizi (`{ "exercise_id", "set_number", "reps", "weight_kg" }`, 1–100 öğe) | boş (`void`) |
| `gym_member_catalog()` | yok | `[{ "id", "name", "source_name", "body_part", "equipment", "target", "tracking_modes" }]` |
| `gym_create_member_program(request_id, expected_version, program_title, exercises)` | `gym_publish_program` ile aynı biçim, üye kendi adına | `ProgramDocument` |

Web paneli bu uçları çağırmaz ve 2. aşamaya kadar üyenin kişisel program, not, yemek ve su verisine hiçbir yoldan erişmez (GB 2.4).

### 7.3 Mevcut uçların hata davranışı

Bu uçlar bölüm 1.4'teki makine kodlarını **kullanmaz**. Hata gövdesi PostgREST biçimindedir ama `message` İngilizce sabit metindir ve HTTP durumları şöyledir:

| HTTP | SQLSTATE | `message` | Ne zaman |
| :-: | --- | --- | --- |
| 403 | `42501` | `Active session required` | Sunucu oturumu aktif değil. Web bunu `message` kodundan ayırt edip "oturum bitti" sayar. |
| 403 | `42501` | `Staff access required` | Çağıran etkin personel değil (`gym_staff_home`) |
| 403 | `42501` | `Assigned trainer required` | Üyenin atanmış antrenörü değil |
| 403 | `42501` | `Member access required` / `Program unavailable` / `Followed program required` | Üye uçları |
| 400 | `22023` | `Invalid program`, `Request already used`, `Invalid session`, `Invalid exercise or set`, `Select an exercise that supports repetitions from the shared catalog` | Doğrulama |
| 409 | `PT409` | `Program version changed` | `expected_version` en son antrenör programı değil |

Karar (AS-1): oturumu iptal edilmiş çağrı **`403` kalır**; mevcut uçların davranışı değişmez. Mevcut web paneli bugün yalnızca `401`'i "oturum bitti" sayar. W1.7 taşımasında eşleme `message` koduna göre genişler: `403` + `Active session required` (yeni uçlardaki `403 session_inactive` gibi) da "oturum bitti" sayılır, diğer `403`'ler yetki hatasıdır, `409` sürüm çakışmasıdır. Değişen yalnızca istemci eşlemesidir.

**Uyumluluk kuralları (B1.2 için):**
- `gym_staff_home().role`: **owner için her zaman `"manager"`** (bugünkü `demo-yonetici` davranışı: seçili şubenin tüm üyelerini görür, `catalog: []`). Owner dışında, seçili şubede `trainer.work` yetkisi varsa `"trainer"` (yalnızca kendisine atanmış üyeler ve `catalog`), yoksa `"manager"` (şubenin tüm üyeleri, `catalog: []`). Owner `trainer.work` yetkisine sahip olsa da bu eski `role` alanı owner için `"manager"` kalır.
- `gym_trainer_member` ve `gym_publish_program` "atanmış antrenör" koşulunu `trainer.work` yetkisi ve **aktif atama** ile kontrol eder. Bu koşul owner için de geçerlidir: aktif atanmamış owner `403 Assigned trainer required` alır. Yetkisi kaldırılan antrenörün çağrısı da aynı hatayı döner.
- `gym_staff_home`'un `branch` parametresi ve fonksiyonun yeniden tanımlanması yukarıda (bölüm 7.1) anlatıldığı gibidir.

---

## 8. Kararlar ve açık sorular

### 8.1 Kararlandı

| # | Konu | Karar | İlgili bölüm |
| :-: | --- | --- | --- |
| AS-1 | Oturumu iptal edilmiş çağrı | `403` kalır. Yeni uçlar `403 session_inactive` döner (`permission_denied`'dan ayrı). JWT yok veya geçersizse geçit `401` döner. Web ikisini de "oturum bitti" sayar ve durum koduyla değil `message` koduyla ayırt eder. Mevcut uçların davranışı değişmez. | 1.4, 1.5, 1.6, 6.1.1, 7.3 |
| AS-2 | Owner ve Antrenörlük | Owner'ın etkin yetkileri 17'nin tamamıdır (`trainer.work` dahil). Ayrı bir "verilebilir yetki" listesi yoktur, `owner_fixed` 17 yetkidir. Yetki ekranında owner satırı kilitli ve "Antrenörlük" dahil dolu. `Üyelerim` owner'da her zaman görünür. Gizlilik sınırı aynı: owner performans ve ölçüm verisini yalnızca aktif atandığı üyede görür. `self_change_forbidden` owner için de geçerli. `gym_staff_home().role` owner için `manager` kalır. | 1.6, 2.3, 3.1, 3.3, 6.1.3, 6.2.5, 6.2.6, 6.4.1, 7.3 |
| AS-3 | Kurulum ilerlemesi | Saklanmaz, veriden türetilir. Ek bir ilerleme ucu yoktur. Zorunlu: işletme adı ve en az bir aktif şube. `managers` ve `team` isteğe bağlıdır, saklanmaz, Dashboard'da "Kurulumu tamamla" kartı olarak gösterilir. | 6.3.4 |
| AS-8 | Çok şubeli `gym_staff_home` | Opsiyonel `branch uuid default null`. Verilmezse çağıranın aktif görevli olduğu ilk şube, verilirse o şubenin kapsamı. Sıfır argümanlı fonksiyon düşürülüp tek imzalı yeniden tanımlanır (B1.2'nin onay gerektiren adımı). Yanıt biçimi aynı. | 7.1, 7.3 |

### 8.2 Açık sorular

Her soruda sözleşmenin **şimdilik** varsaydığı davranış yazılıdır. Karar farklı çıkarsa ilgili uç güncellenir.

| # | Soru | Sözleşmedeki geçici varsayım |
| :-: | --- | --- |
| AS-5 | Geçici şifre ilkesi (en az uzunluk) ve `gym_password_changed`'ın şifrenin gerçekten değiştiğini nasıl doğrulayacağı. Önerilen doğrulama: `auth.users.updated_at` değerinin bayrağın açıldığı andan sonra olması. Bunun şifre değişiminde güncellendiği B1.3'te doğrulanmalı. | En az 10 karakter. Doğrulama başarısızsa `422 password_not_changed`. |
| AS-6 | Logo nasıl yüklenecek? Supabase Storage ve izinleri tanımlı değil. | `logo_url` yalnızca `https://` adresi kabul eder. Dosya yükleme bu sürümde yok. |
| AS-7 | `lock_timeout_minutes` ve `temp_password_valid_hours` için alt ve üst sınırlar GB'de yok. | Sırasıyla 1–240 ve 1–720 (önerilen). |
| AS-9 | `gym_search` sonuç yetkisi GB'de yalnızca "yetkisiyle sınırlı" ve "yalnızca Antrenörlük olan kendi üyelerini görür" şeklinde. Hangi yetkilerin tüm üyeleri gösterdiği açık değil. | 3, 4 veya 5 numaralı yetkiler tüm üyeleri gösterir, yalnızca 16 atanmış üyeleri gösterir (bölüm 6.4.3). |
| AS-10 | GB'de personel durumu üç değer (Aktif, Şifre değişimi bekliyor, Pasif). Devre dışı hesap için ayrı bir durum ve geri açma yok. | `StaffSummary.status` dört değerlidir (`disabled` eklendi). Arayüz `disabled` ve `inactive` durumlarını "Pasif" rozetiyle gösterebilir. Hesabı yeniden açma ucu bu sürümde yoktur. |
| AS-11 | Owner atama için ayrı uç yok. Başka bir kişiyi owner yapma ve owner'ın owner görevini bırakması (devir) nasıl olacak? | `gym_add_assignment` `title: "owner"` ile yalnızca owner tarafından çağrılır. Owner görevini bitirmek `gym_end_assignment` ile yapılır (son owner korunur). |
| AS-12 | Kimin kendi görevini sonlandırabileceği ve kendi şifresini `staff-reset-password` ile sıfırlayıp sıfırlayamayacağı GB'de yok. | Kendi şifresi için `staff-reset-password` ve `staff-disable` `403 self_change_forbidden` döner. Kendi görevini `gym_end_assignment` ile sonlandırmak (son owner değilse) **serbesttir**. |
| AS-13 | Yetki kartlarının `can` / `cannot` kısa metinleri, `hints` ve `confirm` metinleri GB'de yalnızca örneklerle verilmiş. | Örnekler aynen alındı, kalanı önerilen ifadedir. Ürün sahibi metinleri onaylamalı. |
| AS-14 | `program.published` ve `nutrition_target.set` GB 3.5 listesinde yok. | Önerilen tür olarak eklendi, 1. aşamada yazılmaz. |
| AS-15 | `duplicate_check_fields` seçenekleri GB 5.12'de listelenmemiş (yalnızca telefon ve ad+doğum tarihi örneği var). | `phone`, `name_birth_date`. |
| AS-16 | `kvkk_notice_text` için en yüksek uzunluk ve metnin biçimi (düz metin mi, biçimli mi) belirtilmemiş. | Düz metin, en çok 20000 karakter. |
| AS-17 | Bir şubede `staff_count` owner'ı saymıyor. GB'de açık değil. | Owner hariç. |
| AS-18 | Pasife alınan şube yeniden aktif edilince sona erdirilen görevler ne olacak? GB 3.6 yalnızca pasife almayı anlatır. | Görevler geri **gelmez**. Owner gerekirse görevleri yeniden verir. |
| AS-19 | `gym_dashboard` `members_summary` yalnızca aktif ve süresi dolmuş sayar. Dondurulmuş, iptal ve aktivasyon bekleyen durumları 2. aşamada gelir. | 1. aşamada iki değer. Yeni alanlar eklenirse mevcut alanlar değişmez. |
| AS-20 | Owner, `trainer.work` sahibi olduğu için üyeye antrenör atama listesinde (kayıt formundaki "tercih edilen antrenör") ve `class_handover_open` bildirimi alıcılarında yer alır mı? | Yer alır. Owner, şubede aktif görevli antrenör sayılır. |
| AS-21 | **W1.7:** Owner (ve `role: manager` dönen herkes) için `gym_staff_home` atanmış üyeleri ayırt edemiyor; web hoca adını `member.trainer` ile eşleştiriyor. Owner'a ayrıca boş `catalog` dönüyor, bu yüzden owner program yayımlayamıyor. | Açık. Öneri: üye satırına `mine` (boolean) ve `trainer_id` alanı eklenir, owner `trainer.work` sahibi olarak katalog alır. B1.2'de `gym_staff_home` yeniden tanımlanırken yapılır (onay gerektiren adım). |
| AS-22 | **W1.6:** `gym_dashboard.branches_overview` yalnızca `Branch[]` döner; GB 5.1 kartı "her şubenin yöneticisi, personel sayısı" ister. | Açık. Öneri: `branches_overview[]` içine `managers[]` (ad) ve `staff_count` eklenir. Şimdilik web `gym_setup_state.branches`'ten "Owner yönetiyor" etiketi gösterir. |
| AS-23 | **W1.3/W1.6:** Yalnızca `audit.view` olan kişi `gym_staff_list`'i çağıramıyor; işlem geçmişi kişi filtresi bu kişide eksik kalır. | Açık. Öneri: `gym_audit_log` yanıtına süzgeç için `actors[]` (kimlik, ad) eklenir veya `gym_staff_list`'e `audit.view` de izin verilir (yalnızca ad ve kimlik). |
| AS-24 | **W1.5:** Owner dışındaki personel için şube listesi/ayar salt görüntüleme (görev kartı istiyor) ancak `gym_branch_list` yalnızca owner. | Açık. Öneri: ya kart maddesi kaldırılır (şimdiki hâl) ya da `gym_branch_list` kendi görevli şubelerini döner. |
| AS-25 | **W1.5:** `gym_save_branch` 422 `details` biçimi ("name" yalnızca alan adı) ile `client.parseFields`'in beklediği "alan: sebep" biçimi farklı. `gym_set_branch_status` `dry_run` yanıtında `last_active_branch` dönüp dönmeyeceği ve `gym_staff_list`'in görevi sona ermiş (inactive) kişileri döndürüp döndürmediği net değil. | Web her iki biçimi de işliyor, `dry_run`'da `last_active_branch`'in döndüğünü ve `inactive` kişilerin listeye geldiğini varsayıyor. B1.4'te netleştirilmeli. |
| AS-26 | **W1.6:** Hesabım'daki gönüllü şifre değişimi `gym_password_changed`'ı çağırıyor; bayrak kapalıyken `staff.password_changed` audit kaydı yazılıp yazılmayacağı belirsiz. | Açık. Öneri: yalnızca bayrak açıkken yazılsın; gönüllü değişimde ayrı bir kayıt gerekmez. |
| AS-27 | **W1.5:** Logo `https://` adresi alıyor ama panelin CSP'si (`default-src 'self'`) dış resmi engelliyor. | Şimdilik logo gösterilmiyor. Gösterilecekse CSP'ye `img-src 'self' https:` eklenir (T0.1 dosyası) veya logo Supabase Storage'a taşınır. |
| AS-28 | **W1.2:** Ekran kilidi açma yeni bir Auth oturumu açıyor. Sunucuda tek aktif oturum kuralı varsa eski oturum düşer (`session_inactive`). Refresh token kullanılmıyor; JWT süresi (varsayılan 1 saat) dolunca 401 ile girişe dönülür. | Gerçek ortamda denenmeli. Gerekirse kilit açma yeni oturum yerine yalnızca şifre doğrulaması yapar ve JWT yenileme eklenir. |
