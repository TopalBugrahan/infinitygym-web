// Sahte API: korunan mevcut antrenör uçları (API-Sozlesmesi.md bölüm 7.1). Yalnızca ?mock=1 ile js/api/mock.js üzerinden yüklenir.
//   gym_staff_home(branch)  gym_trainer_member(member)  gym_publish_program(member, request_id, expected_version, program_title, exercises)
// Hata biçimi mevcut uçlarınki gibidir (bölüm 7.3): İngilizce sabit `message`, HTTP 403/400/409.
// Profiller: mehmet = Kadıköy antrenörü; ahmet = Ataşehir'de antrenör, Kadıköy'de yönetici rolü; owner = yönetici rolü (atanmış üyesi yok).
// Deneme araçları (tarayıcıda): import('/js/api/mock-uyelerim.js').then(m => m.mockTools.otherDevicePublish(memberId)) / .revokeAssignment(memberId)
import { mapError } from './client.js';

const KADIKOY = '20000000-0000-4000-8000-000000000001';
const ATASEHIR = '20000000-0000-4000-8000-000000000002';
const BRANCH_NAMES = { [KADIKOY]: 'Kadıköy', [ATASEHIR]: 'Ataşehir' };
const MEHMET = 'Mehmet Kaya';
const AHMET = 'Ahmet Yılmaz';
const id = n => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// Hangi profil hangi şubede hangi rolde? (owner her zaman "manager")
const ACCESS = {
    mehmet: { name: MEHMET, branches: { [KADIKOY]: 'trainer' } },
    ahmet: { name: AHMET, branches: { [KADIKOY]: 'manager', [ATASEHIR]: 'trainer' } },
    owner: { name: 'Buğra Topal', branches: { [KADIKOY]: 'manager', [ATASEHIR]: 'manager' } },
};

const MEMBERS = [
    { id: id(1), name: 'Ece Aksoy', status: 'active', expires_on: '2027-03-15', trainer: MEHMET, branch: KADIKOY },
    { id: id(2), name: 'Can Demir', status: 'active', expires_on: '2027-01-30', trainer: MEHMET, branch: KADIKOY },
    { id: id(3), name: 'Işıl Şahin', status: 'expired', expires_on: '2026-11-30', trainer: MEHMET, branch: KADIKOY },
    { id: id(4), name: 'Zeynep Çelik', status: 'active', expires_on: '2027-02-10', trainer: null, branch: KADIKOY },
    { id: id(5), name: 'Burak Öz', status: 'active', expires_on: '2027-04-01', trainer: AHMET, branch: ATASEHIR },
    { id: id(6), name: 'Deniz Arslan', status: 'active', expires_on: '2027-05-20', trainer: AHMET, branch: ATASEHIR },
];

const CATALOG = [
    ['goblet-squat', 'Goblet Squat', 'Goblet Squat', 'Kettlebell', 'Bacak'],
    ['barbell-squat', 'Barbell Squat', 'Barbell Squat', 'Halter', 'Bacak'],
    ['bench-press', 'Bench Press', 'Barbell Bench Press', 'Halter', 'Göğüs'],
    ['db-row', 'Dumbbell Row', 'One-Arm Dumbbell Row', 'Dambıl', 'Sırt'],
    ['lat-pulldown', 'Lat Pulldown', 'Lat Pulldown', 'Kablo', 'Sırt'],
    ['shoulder-press', 'Omuz Press', 'Dumbbell Shoulder Press', 'Dambıl', 'Omuz'],
    ['romanian-deadlift', 'Romen Deadlift', 'Romanian Deadlift', 'Halter', 'Arka bacak'],
    ['glute-bridge', 'Isınma Köprüsü', 'Glute Bridge', 'Vücut ağırlığı', 'Kalça'],
    ['farmer-walk', 'Çiftçi Yürüyüşü', "Farmer's Walk", 'Kettlebell', 'Tüm vücut'],
    ['push-up', 'Şınav', 'Push-up', 'Vücut ağırlığı', 'Göğüs'],
    ['plank', 'Plank', 'Plank', 'Vücut ağırlığı', 'Karın', ['duration']],
    ['leg-press', 'Leg Press', 'Leg Press', 'Makine', 'Bacak'],
].map(([exId, name, source_name, equipment, target, modes]) => ({ id: exId, name, source_name, equipment, target, tracking_modes: modes ?? ['repetitions'] }));

const PERFORMANCE = {
    [id(1)]: [
        { date: '2026-12-12', exercise: 'Goblet Squat', set: 1, reps: 8, weight_kg: 16 },
        { date: '2026-12-12', exercise: 'Goblet Squat', set: 2, reps: 8, weight_kg: 16 },
        { date: '2026-12-10', exercise: 'Bench Press', set: 1, reps: 10, weight_kg: 42.5 },
    ],
    [id(5)]: [{ date: '2026-12-11', exercise: 'Leg Press', set: 1, reps: 12, weight_kg: 80 }],
};

const programs = new Map();      // üye -> ProgramDocument (en son antrenör programı)
const requests = new Map();      // request_id -> { signature, result }
const revoked = new Set();       // atanması kaldırılan üyeler (403 denemesi için)

function document(title, exercises) {
    return {
        id: crypto.randomUUID(),
        title,
        published_at: new Date().toISOString(),
        exercises: exercises.map(item => ({ id: item.exercise_id, name: CATALOG.find(entry => entry.id === item.exercise_id)?.name ?? item.exercise_id, sets: item.sets, reps: item.reps })),
    };
}
programs.set(id(1), document('Temel Kuvvet', [{ exercise_id: 'goblet-squat', sets: 3, reps: 8 }, { exercise_id: 'bench-press', sets: 3, reps: 10 }]));

const error = (status, message, sqlstate) => mapError(status, { code: sqlstate ?? `PT${status}`, message, details: null, hint: null });
const forbidden = message => error(403, message, '42501');
const invalid = message => error(400, message, '22023');

function branchRole(profile, branch) {
    const access = ACCESS[profile] ?? ACCESS.owner;
    const target = branch ?? Object.keys(access.branches)[0];
    const role = access.branches[target];
    if (!role) throw forbidden('Staff access required');
    return { access, target, role };
}

function assignedTo(profile, member) {
    const access = ACCESS[profile] ?? ACCESS.owner;
    return !revoked.has(member.id) && member.trainer === access.name && access.branches[member.branch] != null;
}

export const HANDLERS = {
    gym_staff_home: (body, { profile }) => {
        const { access, target, role } = branchRole(profile, body?.branch ?? null);
        const inBranch = MEMBERS.filter(member => member.branch === target && !revoked.has(member.id));
        const members = (role === 'trainer' ? inBranch.filter(member => member.trainer === access.name) : inBranch)
            .map(({ branch: _branch, ...member }) => member);
        return { role, name: access.name, branch: BRANCH_NAMES[target], members, catalog: role === 'trainer' ? CATALOG : [] };
    },
    gym_trainer_member: (body, { profile }) => {
        const member = MEMBERS.find(item => item.id === body?.member);
        if (!member || !assignedTo(profile, member)) throw forbidden('Assigned trainer required');
        return { program: programs.get(member.id) ?? null, performance: PERFORMANCE[member.id] ?? [] };
    },
    gym_publish_program: (body, { profile }) => {
        const member = MEMBERS.find(item => item.id === body?.member);
        if (!member || !assignedTo(profile, member)) throw forbidden('Assigned trainer required');
        const { request_id: requestId, expected_version: expected, program_title: title, exercises } = body;
        const exercisesValid = Array.isArray(exercises) && exercises.length >= 1 && exercises.length <= 10 && exercises.every(item =>
            CATALOG.some(entry => entry.id === item.exercise_id) && Number.isInteger(item.sets) && item.sets >= 1 && item.sets <= 10
            && Number.isInteger(item.reps) && item.reps >= 1 && item.reps <= 100);
        if (typeof title !== 'string' || title.length < 1 || title.length > 80 || !exercisesValid) throw invalid('Invalid program');
        const signature = JSON.stringify([member.id, expected ?? null, title, exercises]);
        const seen = requests.get(requestId);
        if (seen) {
            if (seen.signature !== signature) throw invalid('Request already used');
            return seen.result;   // aynı request_id + aynı içerik: ilk sonuç aynen döner
        }
        const latest = programs.get(member.id);
        if ((latest?.id ?? null) !== (expected ?? null)) throw error(409, 'Program version changed', 'PT409');
        const result = document(title, exercises);
        programs.set(member.id, result);
        requests.set(requestId, { signature, result });
        mockTools.publishCount += 1;
        return structuredClone(result);
    },
};

/** Tarayıcıdan deneme araçları (testler ve elle deneme). */
export const mockTools = {
    publishCount: 0,
    /** Başka bir cihazdan yeni program yayımlanmış gibi sürümü değiştirir (sonraki yayın 409 alır). */
    otherDevicePublish(memberId) {
        programs.set(memberId, document('Telefondan Yayın', [{ exercise_id: 'leg-press', sets: 4, reps: 10 }]));
    },
    /** Atamayı kaldırır (sonraki üye çağrıları 403 Assigned trainer required alır). */
    revokeAssignment(memberId) {
        revoked.add(memberId);
    },
    members: MEMBERS,
};
