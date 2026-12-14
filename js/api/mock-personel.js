// Sahte API: personel uçları (W1.3). Yalnızca ?mock=1 iken js/api/mock.js üzerinden yüklenir.
// Davranış docs/API-Sozlesmesi.md 6.2.1-6.2.4 ve 6.5'e uyar: kapsam, yetki, korumalar, request_id tekrarı, hata kodları.
// Uçlar: gym_staff_list, gym_staff_detail, gym_add_assignment, gym_end_assignment, staff-create, staff-reset-password, staff-disable.
// mock.js her çağrıda ctx verir: { session, branches, catalog }. Bu dosya mock.js'i içe aktarmaz (döngüsel bağımlılık olmasın).
import { mapError } from './client.js';

const fail = (status, message, details = null) => mapError(status, { code: `PT${status}`, message, details, hint: null });
const validation = (fields, message = 'validation_failed') => fail(422, message, Object.entries(fields).map(([key, reason]) => `${key}: ${reason}`).join('; '));

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const norm = value => String(value ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
const ids = { assignment: 100, staff: 100, audit: 100 };
const uuid = (prefix, n) => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const OWNER = { id: uuid(3, 1), name: 'Buğra Topal' };
let store = null;        // { staff: Map, audit: [] }
const requests = new Map();   // request_id -> { signature, result }

function seed(ctx) {
    const [kadikoy, atasehir] = ctx.branches;
    const template = title => ctx.catalog.templates.find(item => item.title === title).permissions;
    const all = ctx.catalog.owner_fixed;
    let n = 0;
    const make = (staffId, branch, title, permissions, extra = {}) => ({
        id: uuid(4, ++n), staff_id: staffId, branch_id: branch?.id ?? null, branch_name: branch?.name ?? null, title, permissions: [...permissions],
        fixed: title === 'owner', starts_on: '2026-12-12', ends_on: null, ended_at: null, ended_by: null, granted_by: OWNER, ...extra,
    });
    const person = (id, name, email, assignments, extra = {}) => [id, { id, name, email, created_at: '2026-12-12T08:00:00Z', disabled: false, mustChange: false, assignments, ...extra }];
    const ended = { ended_at: '2026-12-13T10:00:00Z', ended_by: OWNER };
    store = {
        staff: new Map([
            person(uuid(3, 1), 'Buğra Topal', 'bugra@example.com', [make(uuid(3, 1), null, 'owner', all)]),
            person(uuid(3, 3), 'Ahmet Yılmaz', 'ahmet@example.com', [
                make(uuid(3, 3), kadikoy, 'custom', ['members.register', 'members.cancel', 'members.freeze']),
                make(uuid(3, 3), atasehir, 'custom', ['trainer.work']),
            ]),
            person(uuid(3, 4), 'Mehmet Kaya', 'mehmet@example.com', [make(uuid(3, 4), kadikoy, 'custom', ['trainer.work'])]),
            person(uuid(3, 5), 'Yeni Personel', 'yeni@example.com', [make(uuid(3, 5), kadikoy, 'receptionist', template('receptionist'))], { mustChange: true }),
            person(uuid(3, 6), 'Selin Aksoy', 'selin@example.com', [make(uuid(3, 6), kadikoy, 'custom', SORUMLU_PERMISSIONS)]),
            person(uuid(3, 7), 'Can Demir', 'can@example.com', [make(uuid(3, 7), kadikoy, 'branch_manager', template('branch_manager'))]),
            person(uuid(3, 8), 'Zeynep Arslan', 'zeynep@example.com', [make(uuid(3, 8), atasehir, 'trainer', template('trainer'), ended)]),
            person(uuid(3, 9), 'Elif Kara', 'elif@example.com', [make(uuid(3, 9), kadikoy, 'receptionist', template('receptionist'), ended)], { disabled: true }),
        ]),
        audit: [],
        n,
    };
    log(ctx, 'staff.assignment_added', 'Görev eklendi', store.staff.get(uuid(3, 3)), kadikoy, '2026-12-12T08:05:00Z', OWNER);
}

const SORUMLU_PERMISSIONS = ['staff.manage', 'audit.view', 'members.register', 'members.cancel', 'members.freeze', 'transfers.prepare'];

/** mock.js: PROFILES.sorumlu = sorumluProfile(...). Personel yönetimi yetkili ama owner olmayan, Kadıköy'de çalışan profil. */
export function sorumluProfile({ context, assignment, BRANCHES }) {
    const id = uuid(3, 6);
    return {
        label: 'Selin Aksoy · Personel yönetimi (owner değil)',
        build: () => context({ id, name: 'Selin Aksoy', email: 'selin@example.com' }, false,
            [assignment(uuid(4, 900), id, BRANCHES[0], SORUMLU_PERMISSIONS)], [BRANCHES[0]]),
    };
}

/* ---------- Yardımcılar ---------- */

const statusOf = a => {
    if (a.ended_at || (a.ends_on && a.ends_on < today())) return 'ended';
    return a.starts_on > today() ? 'scheduled' : 'active';
};
const present = a => ({ ...a, permission_count: a.permissions.length, status: statusOf(a) });
const current = person => person.assignments.filter(a => statusOf(a) !== 'ended');
const summary = person => ({
    id: person.id, name: person.name, email: person.email, created_at: person.created_at,
    status: person.disabled ? 'disabled' : person.mustChange ? 'must_change_password' : current(person).length ? 'active' : 'inactive',
});

const caller = ctx => ctx.session.user;
const isOwner = ctx => ctx.session.is_owner;
const permsIn = (ctx, branchId) => (isOwner(ctx) ? ctx.catalog.owner_fixed : ctx.session.permissions_by_branch[branchId] ?? []);
const manages = (ctx, branchId) => isOwner(ctx) || permsIn(ctx, branchId).includes('staff.manage');
const managedBranchIds = ctx => ctx.branches.filter(branch => manages(ctx, branch.id)).map(branch => branch.id);
const anyPerm = (ctx, key) => isOwner(ctx) || Object.values(ctx.session.permissions_by_branch).some(list => list.includes(key));

function log(ctx, action, label, person, branch, at = new Date().toISOString(), actor = caller(ctx), before = null, after = null, requestId = null) {
    store.audit.unshift({
        id: uuid(6, ++ids.audit), at, actor: { id: actor.id, name: actor.name }, branch_id: branch?.id ?? null, branch_name: branch?.name ?? null,
        action, label, target_type: 'staff', target_id: person.id, target_label: person.name, before, after, request_id: requestId, actor_id: actor.id,
    });
}

/** request_id tekrarı: aynı içerik aynı sonucu döner, farklı içerik 409. */
function idempotent(body, run) {
    const { request_id: requestId, ...rest } = body ?? {};
    if (!requestId) throw validation({ request_id: 'zorunlu' });
    const signature = JSON.stringify(rest);
    const seen = requests.get(requestId);
    if (seen) {
        if (seen.signature !== signature) throw fail(409, 'request_id_conflict');
        return seen.result;
    }
    const result = run();
    requests.set(requestId, { signature, result });
    return result;
}

function checkAssignmentInput(ctx, input, { skipDuplicate = null } = {}) {
    const { title, permissions = [], branch_id: branchId = null, starts_on: startsOn, ends_on: endsOn } = input;
    const titles = ['branch_manager', 'receptionist', 'trainer', 'custom', 'owner'];
    if (!titles.includes(title)) throw validation({ title: 'geçersiz' });
    if (title === 'owner') {
        if (!isOwner(ctx)) throw fail(403, 'owner_only');
        if (branchId !== null || permissions.length) throw fail(422, 'invalid_permission', 'owner görevinde yetki verilemez');
    } else {
        if (!branchId) throw validation({ branch_id: 'zorunlu' }, 'branch_required');
        const branch = ctx.branches.find(item => item.id === branchId);
        if (!branch) throw fail(404, 'not_found');
        if (!manages(ctx, branchId)) throw fail(403, 'permission_denied', 'staff.manage');
        const known = ctx.catalog.owner_fixed;
        if (new Set(permissions).size !== permissions.length || permissions.some(key => !known.includes(key))) throw fail(422, 'invalid_permission');
        if (!isOwner(ctx)) {
            if (!['receptionist', 'trainer'].includes(title)) throw fail(422, 'invalid_title');
            const wanted = ctx.catalog.templates.find(item => item.title === title).permissions;
            if (wanted.length !== permissions.length || wanted.some(key => !permissions.includes(key))) throw fail(422, 'template_required');
            if (wanted.some(key => !permsIn(ctx, branchId).includes(key))) throw fail(403, 'cannot_grant');
        }
        if (skipDuplicate && skipDuplicate.assignments.some(a => a.branch_id === branchId && statusOf(a) !== 'ended')) throw fail(409, 'assignment_exists');
    }
    if (startsOn && endsOn && endsOn < startsOn) throw fail(422, 'invalid_dates');
}

function newAssignment(ctx, staffId, input) {
    const branch = ctx.branches.find(item => item.id === input.branch_id) ?? null;
    store.n += 1;
    return {
        id: uuid(4, store.n + 100), staff_id: staffId, branch_id: branch?.id ?? null, branch_name: branch?.name ?? null, title: input.title,
        permissions: input.title === 'owner' ? [...ctx.catalog.owner_fixed] : [...input.permissions], fixed: input.title === 'owner',
        starts_on: input.starts_on ?? today(), ends_on: input.ends_on ?? null, ended_at: null, ended_by: null,
        granted_by: { id: caller(ctx).id, name: caller(ctx).name },
    };
}

const find = (staffId) => store.staff.get(staffId) ?? null;
const protectedTarget = (ctx, assignments) => !isOwner(ctx) && assignments.some(a => ['owner', 'branch_manager'].includes(a.title));
const strongEnough = value => typeof value === 'string' && value.length >= 10;

/* ---------- Uçlar ---------- */

/** mock.js: ...personelHandlers(() => ({ session, branches, catalog })). Her uç (body) alır; ctx her çağrıda taze üretilir. */
export const personelHandlers = getCtx => wrap(getCtx, {
    gym_staff_list(body, ctx) {
        if (!store) seed(ctx);
        const { branch_id: branchId = null, search, title, permission, status, limit = 50, cursor } = body ?? {};
        if (!isOwner(ctx)) {
            if (!branchId) throw validation({ branch_id: 'zorunlu' }, 'branch_required');
            if (!manages(ctx, branchId)) throw fail(403, 'permission_denied', 'staff.manage');
        }
        if (branchId && !ctx.branches.some(item => item.id === branchId)) throw fail(404, 'not_found');
        const rows = [];
        for (const person of store.staff.values()) {
            const inScope = current(person).filter(a => !branchId || a.branch_id === branchId);
            if (branchId && !inScope.length) continue;
            const info = summary(person);
            if (status && info.status !== status) continue;
            if (title && !inScope.some(a => a.title === title)) continue;
            if (permission && !inScope.some(a => a.permissions.includes(permission))) continue;
            if (search && ![person.name, person.email].some(text => norm(text).includes(norm(search)))) continue;
            rows.push({ staff: info, assignments: inScope.map(present), other_assignment_count: current(person).length - inScope.length });
        }
        rows.sort((a, b) => a.staff.name.localeCompare(b.staff.name, 'tr') || a.staff.id.localeCompare(b.staff.id));
        const start = Number(cursor) || 0;
        const page = rows.slice(start, start + limit);
        return { items: page, next_cursor: start + limit < rows.length ? String(start + limit) : null };
    },

    gym_staff_detail(body, ctx) {
        if (!store) seed(ctx);
        const person = find(body?.staff_id);
        if (!person) throw fail(404, 'not_found');
        const managed = managedBranchIds(ctx);
        const visible = person.assignments.filter(a => isOwner(ctx) || (a.branch_id && managed.includes(a.branch_id)));
        if (!isOwner(ctx) && !current(person).some(a => a.branch_id && managed.includes(a.branch_id))) throw fail(403, 'permission_denied', 'staff.manage');
        const recent = anyPerm(ctx, 'audit.view')
            ? store.audit.filter(entry => entry.target_id === person.id || entry.actor_id === person.id).slice(0, 20).map(({ actor_id, ...entry }) => entry)
            : [];
        return { staff: summary(person), assignments: visible.map(present).reverse(), recent_audit: recent };
    },

    gym_add_assignment(body, ctx) {
        if (!store) seed(ctx);
        return idempotent(body, () => {
            const person = find(body.staff_id);
            if (!person) throw fail(404, 'not_found');
            checkAssignmentInput(ctx, body, { skipDuplicate: person });
            const item = newAssignment(ctx, person.id, body);
            person.assignments.push(item);
            log(ctx, 'staff.assignment_added', 'Görev eklendi', person, ctx.branches.find(b => b.id === item.branch_id), undefined, undefined, null, { title: item.title, permissions: item.permissions }, body.request_id);
            return present(item);
        });
    },

    gym_end_assignment(body, ctx) {
        if (!store) seed(ctx);
        return idempotent(body, () => {
            let person = null;
            let item = null;
            for (const candidate of store.staff.values()) {
                item = candidate.assignments.find(a => a.id === body.assignment_id);
                if (item) { person = candidate; break; }
            }
            if (!item || !(isOwner(ctx) || manages(ctx, item.branch_id))) throw fail(404, 'not_found');
            if (protectedTarget(ctx, [item])) throw fail(403, 'protected_target');
            if (statusOf(item) === 'ended') throw fail(422, 'validation_failed', 'already_ended');
            if (item.title === 'owner' && [...store.staff.values()].flatMap(p => current(p)).filter(a => a.title === 'owner').length <= 1) throw fail(422, 'last_owner');
            item.ended_at = new Date().toISOString();
            item.ended_by = { id: caller(ctx).id, name: caller(ctx).name };
            log(ctx, 'staff.assignment_ended', 'Görev sona erdi', person, ctx.branches.find(b => b.id === item.branch_id), undefined, undefined, null, null, body.request_id);
            return { assignment: present(item), staff_status: summary(person).status };
        });
    },

    'staff-create': (body, ctx) => {
        if (!store) seed(ctx);
        return idempotent(body, () => {
            const fields = {};
            const name = String(body.name ?? '').trim();
            const email = String(body.email ?? '').trim().toLocaleLowerCase('en');
            if (!name || name.length > 80) fields.name = '1-80 karakter olmalı';
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) fields.email = 'geçerli bir e-posta girin';
            const list = body.assignments;
            if (!Array.isArray(list) || list.length < 1 || list.length > 10) fields.assignments = '1-10 görev gerekli';
            else if (new Set(list.map(item => item.branch_id)).size !== list.length) fields.assignments = 'aynı şubeye iki görev verilemez';
            if (Object.keys(fields).length) throw validation(fields);
            if (!strongEnough(body.temp_password)) throw fail(422, 'weak_password');
            for (const item of list) checkAssignmentInput(ctx, item);
            const existing = [...store.staff.values()].find(person => person.email === email);
            if (existing) throw fail(409, 'email_in_use_staff');
            if (['uye@example.com', 'member@example.com'].includes(email)) throw fail(409, 'email_in_use_member');
            store.n += 1;
            const id = uuid(3, 200 + store.n);
            const created = { id, name, email, created_at: new Date().toISOString(), disabled: false, mustChange: true, assignments: [] };
            created.assignments = list.map(item => newAssignment(ctx, id, item));
            store.staff.set(id, created);
            log(ctx, 'staff.created', 'Personel oluşturuldu', created, null, undefined, undefined, null, null, body.request_id);
            for (const item of created.assignments) log(ctx, 'staff.assignment_added', 'Görev eklendi', created, ctx.branches.find(b => b.id === item.branch_id), undefined, undefined, null, { title: item.title }, body.request_id);
            return { staff: summary(created), assignments: created.assignments.map(present), temp_password_expires_at: new Date(Date.now() + 72 * 3600e3).toISOString() };
        });
    },

    'staff-reset-password': (body, ctx) => {
        if (!store) seed(ctx);
        return idempotent(body, () => {
            const person = find(body.staff_id);
            if (!person) throw fail(404, 'not_found');
            const visible = current(person).filter(a => isOwner(ctx) || manages(ctx, a.branch_id));
            if (!isOwner(ctx) && !visible.length) throw fail(403, 'permission_denied', 'staff.manage');
            if (person.id === caller(ctx).id) throw fail(403, 'self_change_forbidden');
            if (protectedTarget(ctx, visible)) throw fail(403, 'protected_target');
            if (!strongEnough(body.temp_password)) throw fail(422, 'weak_password');
            person.mustChange = true;
            log(ctx, 'staff.password_reset', 'Geçici şifre atandı', person, null, undefined, undefined, null, null, body.request_id);
            return { staff_id: person.id, status: summary(person).status, temp_password_expires_at: new Date(Date.now() + 72 * 3600e3).toISOString(), sessions_revoked: true };
        });
    },

    'staff-disable': (body, ctx) => {
        if (!store) seed(ctx);
        return idempotent(body, () => {
            if (!isOwner(ctx)) throw fail(403, 'owner_only');
            const person = find(body.staff_id);
            if (!person) throw fail(404, 'not_found');
            if (person.id === caller(ctx).id) throw fail(403, 'self_change_forbidden');
            if (current(person).some(a => a.title === 'owner') && [...store.staff.values()].filter(p => !p.disabled && current(p).some(a => a.title === 'owner')).length <= 1) throw fail(422, 'last_owner');
            person.disabled = true;
            log(ctx, 'staff.disabled', 'Hesap devre dışı bırakıldı', person, null, undefined, undefined, null, null, body.request_id);
            return { staff_id: person.id, status: 'disabled', sessions_revoked: true };
        });
    },
});

function wrap(getCtx, handlers) {
    return Object.fromEntries(Object.entries(handlers).map(([name, fn]) => [name, body => fn(body, getCtx())]));
}
