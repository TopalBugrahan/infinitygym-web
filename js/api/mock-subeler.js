// Sahte API: şubeler, kurulum durumu ve işletme ayarları (W1.5). Yalnızca ?mock=1 iken js/api/mock.js üzerinden yüklenir.
// Uçlar: gym_branch_list, gym_save_branch, gym_set_branch_status, gym_setup_state, gym_business_settings, gym_save_business_settings
// (ve gym_staff_context için sarmalayıcı: yalnızca AKTİF şubeler + güncel kilit süresi/işletme adı).
// İki veri kümesi vardır:
//   ana      mock.js'in BRANCHES / BUSINESS nesneleri (yerinde güncellenir, diğer sahte uçlar da görür). Personel sayıları ve
//            yöneticiler W1.3'ün sahte personel uçlarından (gym_staff_list...) türetilir; pasife alma görevleri onlarla bitirir.
//   kurulum  "Yeni İşletme · kurulum" profili: işletme adı boş, hiç şube yok. Kendi küçük personel listesi vardır.
// Bu dosya mock.js'i içe aktarmaz (döngüsel bağımlılık olmasın); gerekenleri fonksiyon argümanı olarak alır.
import { mapError } from './client.js';

const fail = (status, message, details = null) => mapError(status, { code: `PT${status}`, message, details, hint: null });
const uuid = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const tr = (a, b) => a.localeCompare(b, 'tr');
const OWNER = { id: '30000000-0000-4000-8000-000000000001', name: 'Buğra Topal' };
const KURULUM_BUSINESS_ID = '10000000-0000-4000-8000-000000000002';
const REQUIRED_FIELDS = ['email', 'birth_date', 'gender', 'emergency_contact', 'source_member_no'];
const DUPLICATE_FIELDS = ['phone', 'name_birth_date'];
const TEMPLATE_KEYS = ['branch_manager', 'receptionist', 'trainer'];
let counter = 100;

const validTimezone = value => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return typeof value === 'string' && value.length > 0; } catch { return false; }
};
const defaultSettings = (name, id) => ({
    business_id: id, name, logo_url: null, currency: 'TRY', default_timezone: 'Europe/Istanbul', lock_timeout_minutes: 10,
    temp_password_valid_hours: 72, required_member_fields: [], duplicate_check_fields: ['phone', 'name_birth_date'],
    kvkk_notice_text: '', kvkk_notice_version: 0, anonymize_after_days: null, permission_templates: null, updated_at: '2026-12-14T09:00:00Z',
});

/* ---------- Kurulum profili ---------- */

const kurulum = {
    branches: [],   // { id, name, address, timezone, status, created_at }
    settings: defaultSettings('', KURULUM_BUSINESS_ID),
    people: [
        { id: '30000000-0000-4000-8000-000000000010', name: 'Zeynep Arslan', email: 'zeynep@example.com', assignments: [] },
        { id: '30000000-0000-4000-8000-000000000011', name: 'Can Demir', email: 'can@example.com', assignments: [] },
    ],
};
const lite = branch => ({ id: branch.id, name: branch.name, status: branch.status, timezone: branch.timezone });

/** mock.js: PROFILES.kurulum = kurulumProfile({ context, assignment, ALL_PERMISSIONS }) */
export function kurulumProfile({ context, assignment, ALL_PERMISSIONS }) {
    return {
        label: 'Yeni işletme · kurulum (şubesiz owner)',
        build: () => {
            const active = kurulum.branches.filter(branch => branch.status === 'active').map(lite);
            const result = context({ id: OWNER.id, name: OWNER.name, email: 'bugra@example.com' }, true,
                [assignment('40000000-0000-4000-8000-000000000000', OWNER.id, null, ALL_PERMISSIONS, 'owner')], active);
            result.business = { id: KURULUM_BUSINESS_ID, name: kurulum.settings.name, logo_url: kurulum.settings.logo_url };
            result.lock_timeout_minutes = kurulum.settings.lock_timeout_minutes;
            return result;
        },
    };
}

/* ---------- İşleyiciler ---------- */

/**
 * mock.js: Object.assign(HANDLERS, subelerHandlers({ HANDLERS, getCtx }))
 * getCtx() -> { profile, session, branches (mock.js BRANCHES, yerinde güncellenir), business (BUSINESS), catalog }
 */
export function subelerHandlers({ HANDLERS, getCtx }) {
    const base = { ...HANDLERS };   // W1.3 personel uçları ve gym_staff_context (ben sarmalayıp geçersiz kılarım)
    const extras = new Map();       // ana veri kümesi: şube kimliği -> { address, created_at, members }
    const mainSettings = { value: null };
    const requests = new Map();

    const isKurulum = () => getCtx().profile === 'kurulum';
    const requireOwner = () => { if (!getCtx().session.is_owner) throw fail(403, 'owner_only'); };
    const settings = () => {
        if (isKurulum()) return kurulum.settings;
        if (!mainSettings.value) {
            const ctx = getCtx();
            mainSettings.value = { ...defaultSettings(ctx.business.name, ctx.business.id), permission_templates: null };
        }
        return mainSettings.value;
    };
    const idempotent = (body, run) => {
        const { request_id: requestId, ...rest } = body ?? {};
        if (!requestId) throw fail(422, 'validation_failed', 'request_id: zorunlu');
        const signature = JSON.stringify(rest);
        const seen = requests.get(requestId);
        if (seen) {
            if (seen.signature !== signature) throw fail(409, 'request_id_conflict');
            return seen.result;
        }
        const result = run();
        requests.set(requestId, { signature, result });
        return result;
    };

    function extra(branch) {
        if (!extras.has(branch.id)) {
            const seeded = { '20000000-0000-4000-8000-000000000001': ['Caferağa Mah. Moda Cad. 12, Kadıköy', 120], '20000000-0000-4000-8000-000000000002': ['Ataşehir Bulvarı 5, Ataşehir', 64] }[branch.id];
            extras.set(branch.id, { address: seeded?.[0] ?? null, created_at: '2026-12-11T10:00:00Z', members: seeded?.[1] ?? 0 });
        }
        return extras.get(branch.id);
    }

    /* Şube listesi + personel verisi: ana kümede W1.3'ün personel uçlarından, kurulumda yerel listeden. */
    function scopedStaff(branchId) {
        if (isKurulum()) {
            return kurulum.people.flatMap(person => {
                const mine = person.assignments.filter(item => item.branch_id === branchId && !item.ended_at);
                return mine.length ? [{ staff: { id: person.id, name: person.name, email: person.email, status: 'active', created_at: '2026-12-12T08:00:00Z' }, assignments: mine, other_assignment_count: person.assignments.filter(item => item.branch_id !== branchId && !item.ended_at).length }] : [];
            });
        }
        return base.gym_staff_list({ branch_id: branchId, limit: 200 }).items;
    }
    const managersOf = branchId => scopedStaff(branchId)
        .filter(item => item.assignments.some(a => a.title === 'branch_manager'))
        .map(item => ({ staff_id: item.staff.id, name: item.staff.name }));

    function present(branch) {
        const managers = managersOf(branch.id);
        const more = isKurulum() ? { address: branch.address ?? null, created_at: branch.created_at, members: 0 } : extra(branch);
        return {
            id: branch.id, business_id: isKurulum() ? KURULUM_BUSINESS_ID : getCtx().business.id, name: branch.name, address: more.address, timezone: branch.timezone,
            status: branch.status, created_at: more.created_at, managers, owner_managed: managers.length === 0,
            staff_count: scopedStaff(branch.id).length, active_member_count: more.members,
        };
    }
    const allBranches = () => (isKurulum() ? kurulum.branches : getCtx().branches);
    const findBranch = id => allBranches().find(branch => branch.id === id) ?? null;
    const activeCount = () => allBranches().filter(branch => branch.status === 'active').length;

    /* ----- Şubeler ----- */

    function branchList(body) {
        requireOwner();
        const includeInactive = body?.include_inactive ?? true;
        const list = allBranches().filter(branch => includeInactive || branch.status === 'active');
        return { branches: list.map(present).sort((a, b) => tr(a.name, b.name)) };
    }

    function saveBranch(body) {
        requireOwner();
        return idempotent(body, () => {
            const name = typeof body.name === 'string' ? body.name.trim() : '';
            const address = body.address == null ? null : String(body.address).trim() || null;
            if (!name || name.length > 80) throw fail(422, 'validation_failed', 'name');
            if (address && address.length > 200) throw fail(422, 'validation_failed', 'address');
            const timezone = body.timezone || settings().default_timezone;
            if (!validTimezone(timezone)) throw fail(422, 'validation_failed', 'timezone');
            if (body.branch_id) {
                const branch = findBranch(body.branch_id);
                if (!branch) throw fail(404, 'not_found');
                branch.name = name;
                branch.timezone = timezone;
                if (isKurulum()) branch.address = address; else extra(branch).address = address;
                return present(branch);
            }
            counter += 1;
            const branch = { id: uuid(counter), name, status: 'active', timezone };
            if (isKurulum()) kurulum.branches.push({ ...branch, address, created_at: now() });
            else {
                getCtx().branches.push(branch);
                extras.set(branch.id, { address, created_at: now(), members: 0 });
            }
            return present(isKurulum() ? kurulum.branches.at(-1) : branch);
        });
    }

    function impactOf(branch) {
        const items = branch.status === 'active' ? scopedStaff(branch.id) : [];
        return {
            active_assignments: items.reduce((sum, item) => sum + item.assignments.length, 0),
            staff_affected: items.length,
            staff_left_without_assignment: items.filter(item => item.other_assignment_count === 0).length,
            active_members: branch.status === 'active' ? (isKurulum() ? 0 : extra(branch).members) : 0,
        };
    }

    function setBranchStatus(body) {
        requireOwner();
        if (!['active', 'inactive'].includes(body?.status)) throw fail(422, 'validation_failed', 'status');
        const branch = findBranch(body.branch_id);
        if (!branch) throw fail(404, 'not_found');
        const deactivating = body.status === 'inactive' && branch.status === 'active';
        if (deactivating && activeCount() <= 1) throw fail(422, 'last_active_branch');
        const zero = { active_assignments: 0, staff_affected: 0, staff_left_without_assignment: 0, active_members: 0 };
        if (body.dry_run) return { applied: false, branch: present(branch), impact: deactivating ? impactOf(branch) : zero };
        return idempotent(body, () => {
            if (branch.status === body.status) return { applied: true, branch: present(branch), impact: zero };
            const impact = deactivating ? impactOf(branch) : zero;
            if (deactivating) {
                if (isKurulum()) for (const person of kurulum.people) person.assignments.filter(a => a.branch_id === branch.id).forEach(a => { a.ended_at = now(); a.status = 'ended'; });
                else for (const item of scopedStaff(branch.id)) for (const a of item.assignments) base.gym_end_assignment({ request_id: crypto.randomUUID(), assignment_id: a.id });
            }
            branch.status = body.status;
            return { applied: true, branch: present(branch), impact };
        });
    }

    /* ----- Kurulum durumu ----- */

    function setupState() {
        requireOwner();
        const ctx = getCtx();
        const name = isKurulum() ? kurulum.settings.name : ctx.business.name;
        const active = allBranches().filter(branch => branch.status === 'active');
        const rows = active.map(branch => { const count = managersOf(branch.id).length; return { id: branch.id, name: branch.name, manager_count: count, owner_managed: count === 0 }; });
        const hasStaff = isKurulum()
            ? kurulum.people.some(person => person.assignments.some(a => !a.ended_at))
            : base.gym_staff_list({ branch_id: null, limit: 200 }).items.some(item => item.assignments.some(a => a.title !== 'owner'));
        return {
            business: { id: isKurulum() ? KURULUM_BUSINESS_ID : ctx.business.id, name },
            completed: Boolean(name) && active.length >= 1,
            current_step: !name ? 'business_info' : active.length === 0 ? 'branches' : 'done',
            active_branch_count: active.length,
            branches: rows,
            optional: { managers: { branches_without_manager: rows.filter(row => row.owner_managed).length }, team: { has_staff_besides_owner: hasStaff } },
        };
    }

    /* ----- Ayarlar ----- */

    function fullSettings() {
        const ctx = getCtx();
        const value = settings();
        const templates = value.permission_templates ?? Object.fromEntries(ctx.catalog.templates.filter(item => TEMPLATE_KEYS.includes(item.title)).map(item => [item.title, item.permissions]));
        return { scope: 'full', ...value, permission_templates: templates };
    }
    function businessSettings() {
        const value = fullSettings();
        if (getCtx().session.is_owner) return value;
        const { scope, business_id, name, logo_url, currency, default_timezone, lock_timeout_minutes, required_member_fields, duplicate_check_fields, kvkk_notice_version } = value;
        return { scope: 'basic', business_id, name, logo_url, currency, default_timezone, lock_timeout_minutes, required_member_fields, duplicate_check_fields, kvkk_notice_version };
    }

    function saveBusinessSettings(body) {
        requireOwner();
        return idempotent(body, () => {
            const changes = body.changes;
            if (!changes || typeof changes !== 'object' || !Object.keys(changes).length) throw fail(422, 'validation_failed', 'changes: en az bir alan gerekli');
            const errors = {};
            const int = (key, min, max) => { const v = changes[key]; if (!Number.isInteger(v) || v < min || v > max) errors[key] = `${min} ile ${max} arasında bir tam sayı olmalı`; };
            const list = (key, allowed, min = 0) => {
                const v = changes[key];
                if (!Array.isArray(v) || new Set(v).size !== v.length || v.some(item => !allowed.includes(item))) errors[key] = 'geçersiz seçim';
                else if (v.length < min) errors[key] = 'en az bir seçim gerekli';
            };
            for (const key of Object.keys(changes)) {
                if (key === 'name') { if (typeof changes.name !== 'string' || !changes.name.trim() || changes.name.trim().length > 80) errors.name = '1-80 karakter olmalı'; }
                else if (key === 'logo_url') { const v = changes.logo_url; if (v !== null && (typeof v !== 'string' || !/^https:\/\/\S+$/i.test(v) || v.length > 500)) errors.logo_url = 'https:// ile başlamalı, en çok 500 karakter'; }
                else if (key === 'currency') { if (!/^[A-Z]{3}$/.test(changes.currency ?? '')) errors.currency = '3 büyük harf olmalı'; }
                else if (key === 'default_timezone') { if (!validTimezone(changes.default_timezone)) errors.default_timezone = 'geçerli bir takvim bölgesi olmalı'; }
                else if (key === 'lock_timeout_minutes') int(key, 1, 240);
                else if (key === 'temp_password_valid_hours') int(key, 1, 720);
                else if (key === 'required_member_fields') list(key, REQUIRED_FIELDS);
                else if (key === 'duplicate_check_fields') list(key, DUPLICATE_FIELDS, 1);
                else if (key === 'kvkk_notice_text') { if (typeof changes[key] !== 'string' || changes[key].length > 20000) errors[key] = 'en çok 20000 karakter'; }
                else if (key === 'anonymize_after_days') { const v = changes[key]; if (v !== null && (!Number.isInteger(v) || v < 30)) errors[key] = '30 veya üzeri olmalı'; }
                else if (key === 'permission_templates') { /* kabul edilir; 1. aşama arayüzü göndermez */ }
                else errors[key] = 'bilinmeyen anahtar';
            }
            if (Object.keys(errors).length) throw fail(422, 'validation_failed', Object.entries(errors).map(([k, v]) => `${k}: ${v}`).join('; '));
            const value = settings();
            const next = { ...changes };
            if ('name' in next) next.name = next.name.trim();
            if ('kvkk_notice_text' in next && next.kvkk_notice_text !== value.kvkk_notice_text) value.kvkk_notice_version += 1;
            Object.assign(value, next, { updated_at: now() });
            if (!isKurulum() && 'name' in next) getCtx().business.name = next.name;
            return fullSettings();
        });
    }

    /* ----- Kurulum profili için küçük personel uçları (ana kümede W1.3'ünkiler kullanılır) ----- */

    const localAssignment = (person, body) => {
        const branch = findBranch(body.branch_id);
        if (!branch) throw fail(404, 'not_found');
        if (branch.status !== 'active') throw fail(422, 'validation_failed', 'branch_id: pasif şube');
        if (person.assignments.some(a => a.branch_id === branch.id && !a.ended_at)) throw fail(409, 'assignment_exists');
        counter += 1;
        const item = {
            id: `40000000-0000-4000-8000-${String(counter).padStart(12, '0')}`, staff_id: person.id, branch_id: branch.id, branch_name: branch.name, title: body.title,
            permissions: [...body.permissions], permission_count: body.permissions.length, fixed: false, starts_on: now().slice(0, 10), ends_on: null,
            ended_at: null, ended_by: null, status: 'active', granted_by: OWNER,
        };
        person.assignments.push(item);
        return item;
    };

    const wrapStaff = {
        gym_staff_list: body => {
            if (!isKurulum()) return base.gym_staff_list(body);
            const search = String(body?.search ?? '').toLocaleLowerCase('tr');
            const items = kurulum.people
                .filter(person => !search || `${person.name} ${person.email}`.toLocaleLowerCase('tr').includes(search))
                .filter(person => !body?.branch_id || person.assignments.some(a => a.branch_id === body.branch_id && !a.ended_at))
                .map(person => {
                    const mine = person.assignments.filter(a => !a.ended_at && (!body?.branch_id || a.branch_id === body.branch_id));
                    return { staff: { id: person.id, name: person.name, email: person.email, status: person.assignments.some(a => !a.ended_at) ? 'active' : 'inactive', created_at: '2026-12-12T08:00:00Z' }, assignments: mine, other_assignment_count: person.assignments.filter(a => !a.ended_at).length - mine.length };
                });
            return { items, next_cursor: null };
        },
        gym_add_assignment: body => {
            if (!isKurulum()) return base.gym_add_assignment(body);
            return idempotent(body, () => {
                const person = kurulum.people.find(item => item.id === body.staff_id);
                if (!person) throw fail(404, 'not_found');
                return localAssignment(person, body);
            });
        },
        gym_end_assignment: body => {
            if (!isKurulum()) return base.gym_end_assignment(body);
            return idempotent(body, () => {
                for (const person of kurulum.people) {
                    const item = person.assignments.find(a => a.id === body.assignment_id);
                    if (!item) continue;
                    if (item.ended_at) throw fail(422, 'validation_failed', 'already_ended');
                    item.ended_at = now(); item.status = 'ended'; item.ended_by = OWNER;
                    return { assignment: item, staff_status: person.assignments.some(a => !a.ended_at) ? 'active' : 'inactive' };
                }
                throw fail(404, 'not_found');
            });
        },
    };

    return {
        ...wrapStaff,
        gym_branch_list: branchList,
        gym_save_branch: saveBranch,
        gym_set_branch_status: setBranchStatus,
        gym_setup_state: setupState,
        gym_business_settings: businessSettings,
        gym_save_business_settings: saveBusinessSettings,
        // Oturum bağlamı: yalnızca aktif şubeler; kilit süresi ve işletme adı ayarlardan okunur (gerçek sunucuda da böyle).
        gym_staff_context: body => {
            const result = base.gym_staff_context(body);
            if (isKurulum()) return result;
            const value = settings();
            const active = result.branches.filter(branch => branch.status === 'active').map(lite);
            const ids = new Set(active.map(branch => branch.id));
            return {
                ...result,
                business: { ...result.business, name: value.name, logo_url: value.logo_url },
                lock_timeout_minutes: value.lock_timeout_minutes,
                branches: active,
                permissions_by_branch: Object.fromEntries(Object.entries(result.permissions_by_branch).filter(([id]) => ids.has(id))),
                assignments: result.assignments.filter(item => !item.branch_id || ids.has(item.branch_id)),
            };
        },
    };
}
