// Sahte API: W1.6 uçları (API-Sozlesmesi.md 6.4 ve 6.3.4). js/api/mock.js bunları HANDLERS'a ekler.
//   gym_dashboard, gym_audit_log, gym_search, gym_notifications, gym_mark_notifications_read, gym_setup_state
// Yetki kuralları sunucudaki gibi uygulanır (kart yetkisi yoksa yanıtta hiç bulunmaz; arama kapsamı yetkiye göre daralır).
// Deneme anahtarları (adres satırı):
//   ?mockfail=gym_dashboard,gym_search   ilgili uçlar 500 döner
//   ?setup=done                          "Kurulumu tamamla" kartı çıkmaz (yöneticisiz şube yok, ekip var)
//   ?mockpoll=1                          gym_notifications her çağrıldığında (ilkinden sonra) yeni bir okunmamış bildirim eklenir
import { mapError } from './client.js';
import { state, permissions as permissionsOf } from '../state.js';

const query = new URLSearchParams(location.search);
const failing = new Set((query.get('mockfail') ?? '').split(',').filter(Boolean));

const KADIKOY = '20000000-0000-4000-8000-000000000001';
const ATASEHIR = '20000000-0000-4000-8000-000000000002';
const BRANCH_NAMES = { [KADIKOY]: 'Kadıköy', [ATASEHIR]: 'Ataşehir' };
const OWNER = { id: '30000000-0000-4000-8000-000000000001', name: 'Buğra Topal' };
const AHMET = { id: '30000000-0000-4000-8000-000000000003', name: 'Ahmet Yılmaz' };
const MEHMET = { id: '30000000-0000-4000-8000-000000000004', name: 'Mehmet Kaya' };

const error = (status, message, details = null) => mapError(status, { code: `PT${status}`, message, details, hint: null });
const owner = () => Boolean(state.session?.is_owner);
const has = (key, branchId) => owner() || permissionsOf(branchId).includes(key);
const hasAny = (keys, branchId) => keys.some(key => has(key, branchId));
const isoDaysAgo = (day, time) => `2026-12-${String(day).padStart(2, '0')}T${time}:00Z`;

/** Türkçe karakter ve büyük/küçük harf duyarsız karşılaştırma. */
const fold = text => String(text).toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');

/** Çağıranın isteğe bağlı şube parametresini doğrular. Döner: şube kimliği veya null (tüm şubeler, yalnızca owner). */
function scopeOf(branchId) {
    if (branchId == null) {
        if (!owner()) throw error(422, 'branch_required');
        return null;
    }
    if (!(state.session?.branches ?? []).some(branch => branch.id === branchId)) throw error(404, 'not_found');
    return branchId;
}

/* ---------- İşlem geçmişi ---------- */

function entry(id, day, time, actor, branch, action, label, targetType, targetLabel, before = null, after = null) {
    return {
        id: `60000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
        at: isoDaysAgo(day, time), actor, branch_id: branch, branch_name: branch ? BRANCH_NAMES[branch] : null,
        action, label, target_type: targetType, target_id: `40000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
        target_label: targetLabel, before, after, request_id: `80000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
    };
}

const PERMS_1 = ['members.register', 'members.cancel', 'members.freeze'];
// Yeniden eskiye doğru sıralı. Sayfalamayı denemek için 30 kayıt.
const AUDIT = [
    entry(30, 14, '09:30', OWNER, KADIKOY, 'staff.permissions_changed', 'Yetkiler değiştirildi', 'assignment', 'Ahmet Yılmaz · Kadıköy', { permissions: ['members.register'] }, { permissions: PERMS_1 }),
    entry(29, 14, '09:10', OWNER, null, 'settings.changed', 'İşletme ayarı değiştirildi', 'business_settings', 'İşletme ayarları', { lock_timeout_minutes: 10 }, { lock_timeout_minutes: 5 }),
    entry(28, 13, '16:45', AHMET, KADIKOY, 'member.cancelled', 'Üyelik iptal edildi', 'member', 'Can Öztürk'),
    entry(27, 13, '15:20', AHMET, KADIKOY, 'member.renewed', 'Üyelik yenilendi', 'member', 'Deniz Aydın'),
    entry(26, 13, '11:05', OWNER, ATASEHIR, 'staff.assignment_added', 'Göreve eklendi', 'assignment', 'Ahmet Yılmaz · Ataşehir', null, { title: 'custom', branch_id: ATASEHIR, permissions: ['trainer.work'] }),
    entry(25, 12, '14:05', AHMET, KADIKOY, 'member.cancelled', 'Üyelik iptal edildi', 'member', 'Emre Çelik'),
    entry(24, 12, '13:40', OWNER, KADIKOY, 'staff.permissions_changed', 'Yetkiler değiştirildi', 'assignment', 'Ahmet Yılmaz · Kadıköy', { permissions: PERMS_1 }, { permissions: ['members.register', 'members.freeze'] }),
    entry(23, 12, '10:15', OWNER, KADIKOY, 'staff.password_reset', 'Geçici şifre atandı', 'staff', 'Ayşe Demirci'),
    entry(22, 11, '17:30', OWNER, KADIKOY, 'staff.created', 'Personel eklendi', 'staff', 'Ayşe Demirci'),
    entry(21, 11, '17:00', OWNER, ATASEHIR, 'branch.created', 'Şube açıldı', 'branch', 'Ataşehir'),
    entry(20, 11, '12:10', AHMET, KADIKOY, 'member.registered', 'Üye kaydedildi', 'member', 'Zeynep Arslan'),
    entry(19, 10, '18:20', MEHMET, KADIKOY, 'program.published', 'Program yayınlandı', 'program', 'Deniz Aydın'),
    entry(18, 10, '16:00', OWNER, KADIKOY, 'staff.assignment_ended', 'Görevden alındı', 'assignment', 'Deniz Yurt · Kadıköy'),
    entry(17, 10, '09:00', null, null, 'staff.password_changed', 'Şifre değiştirildi', 'staff', 'Mehmet Kaya'),
    entry(16, 9, '15:45', AHMET, KADIKOY, 'member.frozen', 'Üyelik donduruldu', 'member', 'Aylin Demir'),
    entry(15, 9, '14:30', OWNER, KADIKOY, 'branch.updated', 'Şube bilgisi güncellendi', 'branch', 'Kadıköy'),
    entry(14, 9, '10:50', AHMET, KADIKOY, 'member.cancelled', 'Üyelik iptal edildi', 'member', 'Derya Şahin'),
    entry(13, 8, '17:15', OWNER, KADIKOY, 'staff.created', 'Personel eklendi', 'staff', 'Mehmet Kaya'),
    entry(12, 8, '16:40', OWNER, KADIKOY, 'staff.created', 'Personel eklendi', 'staff', 'Ahmet Yılmaz'),
    entry(11, 8, '12:00', AHMET, KADIKOY, 'member.renewed', 'Üyelik yenilendi', 'member', 'Aylin Demir'),
    entry(10, 7, '18:05', OWNER, KADIKOY, 'staff.permissions_changed', 'Yetkiler değiştirildi', 'assignment', 'Mehmet Kaya · Kadıköy', { permissions: [] }, { permissions: ['trainer.work'] }),
    entry(9, 7, '14:20', AHMET, KADIKOY, 'member.registered', 'Üye kaydedildi', 'member', 'Ece Yıldız'),
    entry(8, 7, '09:35', OWNER, null, 'settings.changed', 'İşletme ayarı değiştirildi', 'business_settings', 'İşletme ayarları'),
    entry(7, 6, '17:50', AHMET, ATASEHIR, 'member.registered', 'Üye kaydedildi', 'member', 'Burak Aksoy'),
    entry(6, 6, '13:25', OWNER, ATASEHIR, 'staff.assignment_added', 'Göreve eklendi', 'assignment', 'Ahmet Yılmaz · Ataşehir'),
    entry(5, 5, '16:10', AHMET, KADIKOY, 'member.trainer_assigned', 'Antrenör atandı', 'member', 'Deniz Aydın'),
    entry(4, 5, '11:30', AHMET, KADIKOY, 'member.renewed', 'Üyelik yenilendi', 'member', 'Zeynep Arslan'),
    entry(3, 4, '15:00', OWNER, ATASEHIR, 'branch.deactivated', 'Şube pasife alındı', 'branch', 'Ataşehir'),
    entry(2, 4, '09:45', OWNER, KADIKOY, 'staff.owner_granted', 'İşletme yöneticisi yapıldı', 'staff', 'Buğra Topal'),
    entry(1, 3, '10:00', OWNER, KADIKOY, 'branch.created', 'Şube açıldı', 'branch', 'Kadıköy'),
];

/** Çağıranın görebildiği kayıtlar (yetki ve şube kapsamı). */
function visibleAudit(branchId) {
    if (branchId !== null && !has('audit.view', branchId)) throw error(403, 'permission_denied', 'audit.view');
    return branchId === null ? AUDIT : AUDIT.filter(item => item.branch_id === branchId);
}

function auditLog(body = {}) {
    const branchId = scopeOf(body.branch_id);
    const limit = body.limit ?? 50;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw error(422, 'validation_failed', 'limit: 1-100 olmalı');
    let items = visibleAudit(branchId);
    if (body.actor_id) items = items.filter(item => item.actor?.id === body.actor_id);
    if (body.action) items = items.filter(item => (body.action.endsWith('.') ? item.action.startsWith(body.action) : item.action === body.action));
    if (body.target_type) items = items.filter(item => item.target_type === body.target_type);
    if (body.from) items = items.filter(item => item.at >= new Date(body.from).toISOString().replace('.000', ''));
    if (body.to) items = items.filter(item => item.at < new Date(body.to).toISOString().replace('.000', ''));
    let offset = 0;
    if (body.cursor) {
        try { offset = JSON.parse(atob(body.cursor)).offset; } catch { throw error(422, 'validation_failed', 'cursor: geçersiz'); }
    }
    const page = items.slice(offset, offset + limit);
    const next = offset + limit < items.length ? btoa(JSON.stringify({ offset: offset + limit })) : null;
    return { items: page, next_cursor: next };
}

/* ---------- Dashboard ---------- */

const STAFF_BY_BRANCH = {
    [KADIKOY]: { total: 4, by_title: { branch_manager: 1, receptionist: 1, trainer: 1, custom: 1 } },
    [ATASEHIR]: { total: 2, by_title: { receptionist: 1, trainer: 1 } },
};
const MEMBERS_BY_BRANCH = { [KADIKOY]: { active: 118, expired: 12 }, [ATASEHIR]: { active: 64, expired: 9 } };

function dashboard(body = {}) {
    const branchId = scopeOf(body.branch_id);
    const branchIds = branchId ? [branchId] : Object.keys(BRANCH_NAMES);
    const cards = {};
    if (has('staff.manage', branchId)) {
        const by_title = {};
        let total = 0;
        for (const id of branchIds) {
            total += STAFF_BY_BRANCH[id].total;
            for (const [title, count] of Object.entries(STAFF_BY_BRANCH[id].by_title)) by_title[title] = (by_title[title] ?? 0) + count;
        }
        cards.staff_summary = { total, by_title };
    }
    if (has('members.register', branchId)) {
        const active = branchIds.reduce((sum, id) => sum + MEMBERS_BY_BRANCH[id].active, 0);
        const expired = branchIds.reduce((sum, id) => sum + MEMBERS_BY_BRANCH[id].expired, 0);
        cards.members_summary = { active, expired, total: active + expired };
    }
    if (has('trainer.work', branchId)) {
        const mine = owner() ? { assigned_members: 0, awaiting_program: 0 }
            : state.session.user.id === MEHMET.id ? { assigned_members: 9, awaiting_program: 2 } : { assigned_members: 5, awaiting_program: 0 };
        cards.trainer_summary = mine;
    }
    if (has('audit.view', branchId)) cards.recent_audit = visibleAudit(branchId).slice(0, 10);
    if (owner() && branchId === null) {
        cards.branches_overview = (state.session.branches ?? []).filter(branch => branch.status === 'active');
    }
    return { branch_id: branchId, cards };
}

/* ---------- Kurulum durumu ---------- */

function setupState() {
    if (!owner()) throw error(403, 'owner_only');
    const done = query.get('setup') === 'done';
    return {
        business: { id: state.session.business.id, name: state.session.business.name },
        completed: true,
        current_step: 'done',
        active_branch_count: 2,
        branches: [
            { id: KADIKOY, name: 'Kadıköy', manager_count: 1, owner_managed: false },
            { id: ATASEHIR, name: 'Ataşehir', manager_count: done ? 1 : 0, owner_managed: !done },
        ],
        optional: { managers: { branches_without_manager: done ? 0 : 1 }, team: { has_staff_besides_owner: true } },
    };
}

/* ---------- Genel arama ---------- */

const MEMBERS = [
    ['50000000-0000-4000-8000-000000000001', 'Deniz Aydın', 'active', KADIKOY, 'Mehmet Kaya'],
    ['50000000-0000-4000-8000-000000000002', 'Aylin Demir', 'active', KADIKOY, 'Mehmet Kaya'],
    ['50000000-0000-4000-8000-000000000003', 'Can Öztürk', 'expired', KADIKOY, null],
    ['50000000-0000-4000-8000-000000000004', 'Derya Şahin', 'active', KADIKOY, 'Mehmet Kaya'],
    ['50000000-0000-4000-8000-000000000005', 'Ece Yıldız', 'active', KADIKOY, null],
    ['50000000-0000-4000-8000-000000000006', 'Emre Çelik', 'expired', KADIKOY, 'Mehmet Kaya'],
    ['50000000-0000-4000-8000-000000000007', 'Zeynep Arslan', 'active', KADIKOY, null],
    ['50000000-0000-4000-8000-000000000008', 'Deniz Kara', 'active', ATASEHIR, 'Ahmet Yılmaz'],
    ['50000000-0000-4000-8000-000000000009', 'Burak Aksoy', 'active', ATASEHIR, 'Ahmet Yılmaz'],
    ['50000000-0000-4000-8000-000000000010', 'Selin Koç', 'expired', ATASEHIR, null],
    ['50000000-0000-4000-8000-000000000011', 'Deniz Polat', 'active', ATASEHIR, null],
].map(([id, name, status, branch_id, trainer_name]) => ({ id, name, status, branch_id, branch_name: BRANCH_NAMES[branch_id], trainer_name }));

const STAFF = [
    { id: OWNER.id, name: OWNER.name, email: 'bugra@example.com', status: 'active', branches: [KADIKOY, ATASEHIR] },
    { id: AHMET.id, name: AHMET.name, email: 'ahmet@example.com', status: 'active', branches: [KADIKOY, ATASEHIR] },
    { id: MEHMET.id, name: MEHMET.name, email: 'mehmet@example.com', status: 'active', branches: [KADIKOY] },
    { id: '30000000-0000-4000-8000-000000000006', name: 'Ayşe Demirci', email: 'ayse@example.com', status: 'must_change_password', branches: [KADIKOY] },
    { id: '30000000-0000-4000-8000-000000000007', name: 'Deniz Yurt', email: 'denizy@example.com', status: 'active', branches: [ATASEHIR] },
];

function search(body = {}) {
    const term = String(body.term ?? '').trim();
    if (term.length < 2) throw error(422, 'term_too_short');
    const branchId = scopeOf(body.branch_id);
    const needle = fold(term);
    const inScope = item => branchId === null || item.branch_id === branchId;
    let members = [];
    if (hasAny(['members.register', 'members.cancel', 'members.freeze'], branchId)) members = MEMBERS.filter(inScope);
    else if (has('trainer.work', branchId)) members = MEMBERS.filter(item => inScope(item) && item.trainer_name === state.session.user.name);
    members = members.filter(item => fold(item.name).includes(needle)).sort((a, b) => a.name.localeCompare(b.name, 'tr')).slice(0, 20);
    let staff = [];
    if (has('staff.manage', branchId)) {
        staff = STAFF.filter(item => (branchId === null || item.branches.includes(branchId)) && fold(item.name).includes(needle))
            .sort((a, b) => a.name.localeCompare(b.name, 'tr')).slice(0, 20 - members.length)
            .map(({ branches, ...rest }) => rest);
    }
    return { members, staff };
}

/* ---------- Bildirimler ---------- */

const NOTIFICATIONS = {
    [OWNER.id]: [
        notification('01', 'transfer_approval_pending', '2026-12-14T08:50:00Z', null, 'Onayınızı bekleyen transfer var', 'Deniz Aydın için Ataşehir şubesine geçiş talebi.', '#/transferler'),
        notification('02', 'kvkk_request_received', '2026-12-13T12:00:00Z', '2026-12-13T12:30:00Z', 'KVKK talebi geldi', 'Bir üye verisinin silinmesini istedi.', '#/ayarlar'),
    ],
    [AHMET.id]: [
        notification('11', 'permissions_updated', '2026-12-14T09:30:00Z', null, 'Yetkileriniz güncellendi', 'Üyelik iptali eklendi. Tahsilatları görme kaldırıldı.', '#/hesabim'),
        notification('12', 'trainer_members_unassigned', '2026-12-12T10:00:00Z', null, 'Antrenörü görevden alınan üyeler antrenörsüz kaldı', '3 üyenin yeni bir antrenöre ihtiyacı var.', '#/uyeler'),
        notification('13', 'permissions_updated', '2026-12-10T09:00:00Z', '2026-12-10T09:20:00Z', 'Yetkileriniz güncellendi', 'Üyelik dondurma eklendi.', '#/hesabim'),
    ],
    [MEHMET.id]: [],
};
let notificationCalls = 0;
let extraNotification = 0;

function notification(id, type, created_at, read_at, title, body, route) {
    return { id: `70000000-0000-4000-8000-0000000000${id}`, type, created_at, read_at, title, body, route, branch_id: KADIKOY, target: null };
}

const myNotifications = () => (NOTIFICATIONS[state.session.user.id] ??= []);
const unreadCount = () => myNotifications().filter(item => !item.read_at).length;

function notifications(body = {}) {
    notificationCalls += 1;
    if (query.get('mockpoll') === '1' && notificationCalls > 1) {
        extraNotification += 1;
        myNotifications().unshift(notification(String(40 + extraNotification), 'permissions_updated', new Date().toISOString().replace(/\.\d+Z$/, 'Z'), null,
            'Yetkileriniz güncellendi', `Yeni bildirim ${extraNotification}.`, '#/hesabim'));
    }
    const limit = body.limit ?? 30;
    const items = myNotifications().filter(item => !body.unread_only || !item.read_at).slice(0, limit);
    return { unread_count: unreadCount(), items, next_cursor: null };
}

function markNotificationsRead(body = {}) {
    const ids = Array.isArray(body.ids) && body.ids.length ? new Set(body.ids) : null;
    let marked = 0;
    for (const item of myNotifications()) {
        if (item.read_at || (ids && !ids.has(item.id))) continue;
        item.read_at = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
        marked += 1;
    }
    return { marked, unread_count: unreadCount() };
}

/** js/api/mock.js bunları HANDLERS'a ekler. Her işleyici (gövde) alır. */
export const handlers = Object.fromEntries(Object.entries({
    gym_dashboard: dashboard,
    gym_audit_log: auditLog,
    gym_search: search,
    gym_notifications: notifications,
    gym_mark_notifications_read: markNotificationsRead,
    gym_setup_state: setupState,
}).map(([name, fn]) => [name, body => {
    if (failing.has(name)) throw error(500, 'internal_error', 'sahte sunucu hatası');
    return fn(body);
}]));
