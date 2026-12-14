// Sahte API. YALNIZCA `?mock=1` ile açıldığında js/app.js tarafından dinamik olarak yüklenir.
// Yanıtlar docs/API-Sozlesmesi.md'deki örneklere birebir uyar. Dört profil vardır:
//   owner  Buğra Topal  (işletme yöneticisi, 17/17 yetki, iki şube)
//   ahmet  Ahmet Yılmaz (Kadıköy: 3 yetki, Ataşehir: yalnızca trainer.work)
//   mehmet Mehmet Kaya  (Kadıköy: yalnızca trainer.work)
//   yeni   Yeni Personel (Kadıköy: resepsiyon yetkileri; must_change_password true, şifre belirleyene kadar)
// Ekran kilidi denemek için: ?mock=1&lock=5 (boşta 5 saniye sonra kilitlenir). Kilit şifresi: MOCK_PASSWORD.
// Not: sahte mod yalnızca ?mock=1 ile yüklenir; buradaki şifre gerçek bir hesaba ait değildir.
// Hata denemek için özel uçlar: mock_error_401, mock_error_session_inactive, mock_error_403, mock_error_409,
// mock_error_422, mock_error_network, mock_error_500 (ui-demo kullanır).
import { ApiError, mapError } from './client.js';
import { HANDLERS as UYELERIM_HANDLERS } from './mock-uyelerim.js';
import { handlers as DASHBOARD_HANDLERS } from './mock-dashboard.js';   // W1.6
import { personelHandlers, sorumluProfile } from './mock-personel.js';   // W1.3
import { subelerHandlers, kurulumProfile } from './mock-subeler.js';   // W1.5

const BUSINESS = { id: '10000000-0000-4000-8000-000000000001', name: 'Infinity Gym', logo_url: null };
const BRANCHES = [
    { id: '20000000-0000-4000-8000-000000000001', name: 'Kadıköy', status: 'active', timezone: 'Europe/Istanbul' },
    { id: '20000000-0000-4000-8000-000000000002', name: 'Ataşehir', status: 'active', timezone: 'Europe/Istanbul' },
];
const [KADIKOY, ATASEHIR] = BRANCHES.map(branch => branch.id);
const OWNER_ID = '30000000-0000-4000-8000-000000000001';
const GRANTED_BY = { id: OWNER_ID, name: 'Buğra Topal' };

export const ALL_PERMISSIONS = [
    'staff.manage', 'audit.view', 'members.register', 'members.cancel', 'members.freeze', 'transfers.prepare',
    'transfers.approve', 'payments.view', 'payments.adjust', 'inventory.manage', 'hours.manage', 'content.manage',
    'prices.manage', 'classes.manage', 'reports.branch', 'trainer.work', 'data.export',
];

function assignment(id, staffId, branch, permissions, title = 'custom') {
    return {
        id, staff_id: staffId, branch_id: branch?.id ?? null, branch_name: branch?.name ?? null, title,
        permissions, permission_count: permissions.length, fixed: title === 'owner',
        starts_on: '2026-12-12', ends_on: null, ended_at: null, ended_by: null, status: 'active', granted_by: GRANTED_BY,
    };
}

export const MOCK_PASSWORD = 'mock123456';
const passwordSet = new Set();   // şifresini belirleyen sahte profiller
export const lockSeconds = (() => {
    const value = Number(new URLSearchParams(location.search).get('lock'));
    return Number.isFinite(value) && value > 0 ? value : null;
})();

function context(user, isOwner, assignments, branches, mustChange = false) {
    return {
        user: { ...user, must_change_password: mustChange, temp_password_expires_at: mustChange ? '2026-12-20T09:00:00Z' : null },
        business: BUSINESS,
        is_owner: isOwner,
        lock_timeout_minutes: 10,
        assignments,
        branches,
        permissions_by_branch: Object.fromEntries(branches.map(branch => [
            branch.id,
            isOwner ? ALL_PERMISSIONS : assignments.find(item => item.branch_id === branch.id)?.permissions ?? [],
        ])),
    };
}

const PROFILES = {
    owner: {
        label: 'Buğra Topal · İşletme yöneticisi',
        build: () => context(
            { id: OWNER_ID, name: 'Buğra Topal', email: 'bugra@example.com' }, true,
            [assignment('40000000-0000-4000-8000-000000000000', OWNER_ID, null, ALL_PERMISSIONS, 'owner')], BRANCHES,
        ),
    },
    ahmet: {
        label: 'Ahmet Yılmaz · 3 yetki',
        build: () => context(
            { id: '30000000-0000-4000-8000-000000000003', name: 'Ahmet Yılmaz', email: 'ahmet@example.com' }, false,
            [
                assignment('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', BRANCHES[0], ['members.register', 'members.cancel', 'members.freeze']),
                assignment('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', BRANCHES[1], ['trainer.work']),
            ], BRANCHES,
        ),
    },
    mehmet: {
        label: 'Mehmet Kaya · yalnızca Antrenörlük',
        build: () => context(
            { id: '30000000-0000-4000-8000-000000000004', name: 'Mehmet Kaya', email: 'mehmet@example.com' }, false,
            [assignment('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004', BRANCHES[0], ['trainer.work'])],
            [BRANCHES[0]],
        ),
    },
};

PROFILES.yeni = {
    label: 'Yeni Personel · şifre belirlemesi gerekli',
    build: () => context(
        { id: '30000000-0000-4000-8000-000000000005', name: 'Yeni Personel', email: 'yeni@example.com' }, false,
        [assignment('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000005', BRANCHES[0], ['members.register', 'members.cancel', 'members.freeze', 'transfers.prepare'], 'receptionist')],
        [BRANCHES[0]], !passwordSet.has('yeni'),
    ),
};
PROFILES.sorumlu = sorumluProfile({ context, assignment, BRANCHES });   // W1.3: staff.manage sahibi, owner değil
PROFILES.kurulum = kurulumProfile({ context, assignment, ALL_PERMISSIONS });   // W1.5: işletme adı boş, şubesiz owner (kurulum sihirbazı)
const mustChangeNow = () => currentProfile === 'yeni' && !passwordSet.has('yeni');

/** Auth şifre güncellemesinin sahte karşılığı (PUT /auth/v1/user): 422 weak_password / same_password. */
export async function setPassword(password) {
    await sleep(LATENCY_MS);
    if (password.length < 10) throw new ApiError({ status: 422, code: 'weak_password', kind: 'validation', fields: { password: 'Şifre en az 10 karakter olmalı.' } });
    if (password === MOCK_PASSWORD) throw new ApiError({ status: 422, code: 'same_password', kind: 'validation', fields: { password: 'Yeni şifre eskisinden farklı olmalı.' } });
    if (currentProfile === 'yeni') passwordSet.add('yeni');
}

/** Ekran kilidi şifre doğrulamasının sahte karşılığı (password grant). Yanlışsa 400 invalid_credentials. */
export async function verifyPassword(_email, password) {
    await sleep(LATENCY_MS);
    if (password !== MOCK_PASSWORD && !(currentProfile === 'yeni' && passwordSet.has('yeni'))) {
        throw new ApiError({ status: 400, code: 'invalid_credentials', kind: 'credentials' });
    }
}

export const profiles = Object.entries(PROFILES).map(([id, profile]) => ({ id, label: profile.label }));
let currentProfile = 'owner';
export const getProfile = () => currentProfile;
export function setProfile(id) {
    if (!PROFILES[id]) throw new Error('Bilinmeyen profil: ' + id);
    currentProfile = id;
}

/* ---------- Yetki kataloğu (API-Sozlesmesi.md 3.1 / 3.2 / 3.3 / 3.4) ---------- */
// [numara, anahtar, grup, ad, hassas, yollar, what, example, opens, can, cannot]
const PERMISSION_ROWS = [
    [1, 'staff.manage', 'team', 'Personel yönetimi', true, ['#/personel'], 'Ekibe yeni kişi ekler, görevden alır, şifre yeniler.', 'Yeni başlayan resepsiyon görevlisinin hesabını açar.', 'Personel', 'Personel ekleyebilir ve görevden alabilir', 'Personel ekleyemez'],
    [2, 'audit.view', 'team', 'İşlem geçmişi', false, ['#/personel'], 'Panelde kimin ne yaptığını görür.', '"Dün bu üyeyi kim iptal etti?" sorusunun cevabını bulur.', 'Personel → İşlem geçmişi', 'İşlem geçmişini görebilir', 'İşlem geçmişini göremez'],
    [3, 'members.register', 'members', 'Üye kaydı ve yenileme', false, ['#/uyeler'], 'Yeni üye kaydeder, üyeliği yeniler, ödemeyi girer, QR kod üretir, antrenör atar.', 'Yeni gelen üyeyi kaydeder ve aldığı 20.000 TL\'yi girer.', 'Üyeler', 'Yeni üye kaydı yapabilir', 'Yeni üye kaydedemez'],
    [4, 'members.cancel', 'members', 'Üyelik iptali', true, ['#/uyeler'], 'Üyeliği hemen veya dönem sonunda bitirir.', '"Artık gelmeyeceğim" diyen üyenin üyeliğini kapatır.', 'Üyeler → İptal', 'Üyelik iptal edebilir', 'Üyelik iptal edemez'],
    [5, 'members.freeze', 'members', 'Dondurma ve geçici erişim', false, ['#/uyeler'], 'Üyeliği belirli tarihler için dondurur, başka şubeye geçici giriş izni verir.', 'Tatile giden üyenin üyeliğini 2 hafta dondurur.', 'Üyeler → Dondur, Geçici erişim', 'Üyelik dondurabilir ve geçici erişim verebilir', 'Üyelik donduramaz'],
    [6, 'transfers.prepare', 'members', 'Transfer hazırlama', false, ['#/transferler'], 'Üyenin ana şubesini değiştirme talebini hazırlar.', 'Taşınan üyenin Beşiktaş\'a geçiş talebini oluşturur.', 'Transferler', 'Şube değiştirme talebi hazırlayabilir', 'Şube değiştirme talebi hazırlayamaz'],
    [7, 'transfers.approve', 'members', 'Transfer onayı', false, ['#/transferler'], 'Hazırlanan şube değişikliği talebini onaylar veya reddeder.', 'Beşiktaş\'a geçiş talebini onaylar.', 'Transferler → Onay', 'Şube değiştirme talebini onaylayabilir', 'Şube değiştirme talebini onaylayamaz'],
    [8, 'payments.view', 'money', 'Tahsilatları görme', false, ['#/tahsilatlar'], 'Şubede alınan ödemelerin listesini ve toplamını görür.', '"Bu ay ne kadar tahsil ettik?" sorusunun cevabını görür.', 'Tahsilatlar', 'Tahsilat listesini ve toplamlarını görebilir', 'Tahsilat toplamlarını göremez'],
    [9, 'payments.adjust', 'money', 'Tahsilat düzeltme ve iade', true, ['#/tahsilatlar'], 'Yanlış girilen ödemeyi düzeltir, iadeyi kaydeder.', '2.000 yerine 20.000 yazılması gereken kaydı düzeltir.', 'Tahsilatlar → Düzelt, İade', 'Tahsilat düzeltebilir ve iade kaydedebilir', 'Tahsilat düzeltemez'],
    [10, 'inventory.manage', 'branch', 'Envanter', false, ['#/envanter'], 'Şubedeki alet ve alanları girer.', 'Yeni gelen koşu bandını listeye ekler.', 'Envanter', 'Ekipman listesini düzenleyebilir', 'Ekipman listesini düzenleyemez'],
    [11, 'hours.manage', 'branch', 'Çalışma saatleri', false, ['#/sube-icerik'], 'Açılış ve kapanış saatlerini, tatil günlerini girer.', 'Bayramda salonun kapalı olacağını girer.', 'Şube sayfası → Saatler', 'Çalışma saatlerini değiştirebilir', 'Çalışma saatlerini değiştiremez'],
    [12, 'content.manage', 'branch', 'Duyuru ve kampanya', false, ['#/sube-icerik'], 'Üyelerin uygulamada gördüğü duyuru ve kampanyaları yayınlar.', '"Arkadaşını getir, %20 indirim" kampanyasını açar.', 'Şube sayfası → Duyurular', 'Duyuru ve kampanya yayınlayabilir', 'Duyuru ve kampanya yayınlayamaz'],
    [13, 'prices.manage', 'branch', 'Üyelik fiyatları', true, ['#/sube-icerik'], 'Paket fiyatlarını belirler.', 'Aylık üyeliği 2.000 TL\'den 2.200 TL\'ye çıkarır.', 'Şube sayfası → Fiyatlar', 'Üyelik fiyatlarını değiştirebilir', 'Fiyat değiştiremez'],
    [14, 'classes.manage', 'branch', 'Grup dersi yönetimi', false, ['#/dersler'], 'Herhangi bir grup dersini iptal eder, saatini değiştirir, başka hocaya verir.', 'Hocası hasta olan pilates dersini başka hocaya devreder.', 'Grup dersleri', 'Grup derslerini iptal edebilir veya devredebilir', 'Başkasının grup dersine müdahale edemez'],
    [15, 'reports.branch', 'reports', 'Şube raporları', false, ['#/raporlar'], 'Şubenin üye sayısını, yeni kayıtları ve gelirini görür.', '"Bu ay kaç yeni üye geldi?" sorusunun cevabını görür.', 'Raporlar', 'Şube raporlarını görebilir', 'Şube raporlarını göremez'],
    [16, 'trainer.work', 'trainer', 'Antrenörlük', false, ['#/uyelerim', '#/dersler'], 'Üyelere hoca olarak atanabilir, onlara program yazar, kaldırdıkları ağırlıkları görür, beslenme hedefi girer, kendi grup dersini açar.', 'Kendisine atanan üyeye haftalık program hazırlar.', 'Üyelerim, Grup dersleri', 'Üyelere antrenör olarak program yazabilir', 'Antrenör olarak çalışamaz'],
    [17, 'data.export', 'data', 'Dışa aktarma', true, [], 'Görebildiği listeleri Excel dosyası olarak bilgisayara indirir.', 'Ay sonunda tahsilat listesini muhasebeye göndermek için indirir.', 'Sayfalardaki "Dışa aktar" butonu', 'Listeleri Excel olarak indirebilir', 'Liste indiremez'],
];

function catalog() {
    return {
        total: 17,
        owner_fixed: [...ALL_PERMISSIONS],
        groups: [
            { key: 'team', name: 'Ekip', icon: '👥', description: 'Personel ekleme ve kayıtları görme', order: 1 },
            { key: 'members', name: 'Üyeler', icon: '🧾', description: 'Üyelerle ilgili günlük işler', order: 2 },
            { key: 'money', name: 'Para', icon: '💰', description: 'Tahsilat ve iade', order: 3 },
            { key: 'branch', name: 'Şube', icon: '🏢', description: 'Şubenin bilgileri ve içerikleri', order: 4 },
            { key: 'reports', name: 'Raporlar', icon: '📊', description: 'Şubenin genel durumu', order: 5 },
            { key: 'trainer', name: 'Antrenörlük', icon: '🏋️', description: 'Üyelere hocalık', order: 6 },
            { key: 'data', name: 'Veri', icon: '📤', description: 'Listeleri bilgisayara indirme', order: 7 },
        ],
        permissions: PERMISSION_ROWS.map(([number, key, group, name, sensitive, routes, what, example, opens, can, cannot]) => ({
            number, key, group, name, what, example, opens, routes, can, cannot, sensitive,
            confirm: key === 'members.cancel' ? '{name} üyelikleri iptal edebilecek. İptal edilen üye salona giremez. Devam edilsin mi?' : null,
            order: number,
        })),
        templates: [
            { title: 'branch_manager', label: 'Şube yöneticisi', permissions: ALL_PERMISSIONS.filter(key => !['content.manage', 'prices.manage', 'reports.branch', 'trainer.work', 'data.export'].includes(key)) },
            { title: 'receptionist', label: 'Resepsiyon', permissions: ['members.register', 'members.cancel', 'members.freeze', 'transfers.prepare'] },
            { title: 'trainer', label: 'Antrenör', permissions: ['inventory.manage', 'trainer.work'] },
            { title: 'custom', label: 'Özel', permissions: [] },
        ],
        hints: [
            { when_on_any: ['payments.adjust'], when_off_all: ['payments.view'], message: '{name} tahsilat düzeltebilecek ama tahsilat listesini göremeyecek. Tahsilatları görme yetkisini de açmak ister misiniz?' },
            { when_on_any: ['members.cancel', 'members.freeze'], when_off_all: ['members.register'], message: '{name} üyeleri arayıp iptal veya dondurma yapabilecek, yeni üye kaydedemeyecek.' },
        ],
    };
}

/* ---------- Aktarıcı ---------- */

const LATENCY_MS = 350;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const copy = value => structuredClone(value);

const ERROR_RPCS = {
    mock_error_401: () => mapError(401, null),
    mock_error_session_inactive: () => mapError(403, { code: 'PT403', message: 'session_inactive', details: null, hint: null }),
    mock_error_403: () => mapError(403, { code: 'PT403', message: 'permission_denied', details: 'payments.adjust', hint: null }),
    mock_error_409: () => mapError(409, { code: 'PT409', message: 'version_conflict', details: null, hint: null }),
    mock_error_422: () => mapError(422, { code: 'PT422', message: 'validation_failed', details: 'name: boş bırakılamaz; email: geçerli bir e-posta girin', hint: null }),
    mock_error_500: () => mapError(500, { code: 'PT500', message: 'internal_error', details: 'sahte sunucu hatası', hint: null }),
    mock_error_network: () => new ApiError({ kind: 'network', code: 'network_error', details: 'Failed to fetch' }),
};

const HANDLERS = {
    ...DASHBOARD_HANDLERS,   // W1.6: gym_dashboard, gym_audit_log, gym_search, gym_notifications, gym_mark_notifications_read, gym_setup_state (js/api/mock-dashboard.js; sonrakiler geçersiz kılabilir)
    ...personelHandlers(() => ({ session: PROFILES[currentProfile].build(), branches: BRANCHES, catalog: catalog() })),   // W1.3: personel uçları (js/api/mock-personel.js)
    ...UYELERIM_HANDLERS,   // W1.7: gym_staff_home, gym_trainer_member, gym_publish_program (js/api/mock-uyelerim.js)
    gym_staff_context: () => PROFILES[currentProfile].build(),
    gym_permission_catalog: () => catalog(),
    gym_password_changed: () => ({ must_change_password: false }),
    gym_business_settings: () => ({
        scope: currentProfile === 'owner' ? 'full' : 'basic', business_id: BUSINESS.id, name: BUSINESS.name, logo_url: null,
        currency: 'TRY', default_timezone: 'Europe/Istanbul', lock_timeout_minutes: 10,
        required_member_fields: [], duplicate_check_fields: ['phone', 'name_birth_date'], kvkk_notice_version: 0,
    }),
};
Object.assign(HANDLERS, subelerHandlers({ HANDLERS, getCtx: () => ({ profile: currentProfile, session: PROFILES[currentProfile].build(), branches: BRANCHES, business: BUSINESS, catalog: catalog() }) }));   // W1.5: şube/kurulum/ayar uçları (js/api/mock-subeler.js); personel ve context uçlarını sarmalar
const ALLOWED_WHILE_MUST_CHANGE = new Set(['gym_staff_context', 'gym_password_changed']);

/** js/app.js: api.useTransport(mockTransport) */
export async function mockTransport({ type, name, body }) {
    await sleep(LATENCY_MS);
    if (ERROR_RPCS[name]) throw ERROR_RPCS[name]();
    if (mustChangeNow() && !ALLOWED_WHILE_MUST_CHANGE.has(name)) throw mapError(403, { code: 'PT403', message: 'password_change_required', details: null, hint: null });
    const handler = type === 'rpc' || name.includes('-') ? HANDLERS[name] : null;   // Edge Function adları tireli (staff-create)
    if (!handler) throw mapError(404, { code: 'PT404', message: 'not_found', details: `sahte API'de yok: ${name}`, hint: null });
    return copy(handler(body, { profile: currentProfile }));
}
