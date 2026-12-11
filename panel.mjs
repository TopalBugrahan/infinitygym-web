const byId = id => document.getElementById(id);
const login = byId('login');
const publish = byId('publish');
const notice = byId('notice');
const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'Europe/Istanbul' });
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
let config;
let token;
let home;
let selected;
let currentProgram;
let pendingPublish;
let busy = false;

function node(tag, value) {
    const element = document.createElement(tag);
    if (value != null) element.textContent = value;
    return element;
}

async function call(path, body, accessToken = token) {
    const response = await fetch(config.url + path, {
        method: 'POST',
        redirect: 'error',
        headers: {
            apikey: config.key,
            'Content-Type': 'application/json',
            ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw Object.assign(new Error('Request failed'), { status: response.status });
    const result = await response.text();
    return result ? JSON.parse(result) : null;
}
const rpc = (name, args = {}) => call('/rest/v1/rpc/' + name, args);

async function run(operation, failure) {
    if (busy) return;
    busy = true;
    notice.textContent = '';
    byId('panel').setAttribute('aria-busy', 'true');
    try {
        await operation();
    } catch (error) {
        if (token && error.status === 401) {
            reset();
            notice.textContent = 'Oturum sona erdi. Yeniden giriş yapın.';
        } else if (error.status === 403) {
            notice.textContent = 'Bu işlem için yetkiniz yok.';
        } else if (error.status === 409) {
            notice.textContent = 'Bu üyeye yeni bir program yayımlandı. Üye detayını yenileyin.';
        } else {
            notice.textContent = failure;
        }
    } finally {
        byId('panel').removeAttribute('aria-busy');
        busy = false;
    }
}

function reset() {
    token = undefined;
    home = undefined;
    selected = undefined;
    currentProgram = undefined;
    pendingPublish = undefined;
    byId('staff').textContent = '';
    byId('search').value = '';
    byId('membership').replaceChildren();
    byId('members').replaceChildren();
    byId('member-title').textContent = '';
    byId('performance').replaceChildren();
    byId('current').textContent = '';
    publish.reset();
    byId('exercises').replaceChildren();
    byId('detail').hidden = true;
    byId('panel').hidden = true;
    byId('logout').hidden = true;
    byId('entry').hidden = false;
}

function renderMembers() {
    const term = byId('search').value.trim().toLocaleLowerCase('tr');
    const matches = home.members.filter(member => member.name.toLocaleLowerCase('tr').includes(term));
    byId('members').replaceChildren(...matches.map(member => {
        const button = node('button', member.name);
        button.type = 'button';
        button.setAttribute('aria-pressed', selected?.id === member.id);
        button.addEventListener('click', () => run(() => openMember(member), 'Üye bilgileri alınamadı.'));
        const item = node('li');
        item.append(button);
        return item;
    }));
    if (!matches.length) byId('members').append(node('li', 'Üye bulunamadı.'));
}

function exerciseSearchKey(value) {
    return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ı', 'i');
}

function exerciseRow() {
    const row = node('div');
    row.className = 'exercise';
    const picker = node('div');
    picker.className = 'exercise-picker';
    const label = node('label', 'Katalogda hareket ara');
    const search = node('input');
    Object.assign(search, { type: 'search', placeholder: 'Örn. goblet squat', autocomplete: 'off' });
    const picked = node('input');
    Object.assign(picked, { type: 'hidden', name: 'exercise' });
    const choices = node('ul');
    choices.className = 'exercise-choices';
    choices.setAttribute('aria-label', 'Katalog sonuçları');
    choices.hidden = true;
    const count = node('span');
    count.className = 'exercise-search-status';
    count.setAttribute('role', 'status');
    label.append(search);
    picker.append(label, picked, count, choices);
    row.append(picker);
    search.addEventListener('input', () => {
        picked.value = '';
        const terms = exerciseSearchKey(search.value.trim()).split(/\s+/).filter(Boolean);
        choices.replaceChildren();
        choices.hidden = !terms.length;
        if (!terms.length) {
            count.textContent = '';
            return;
        }
        const matches = home.catalog.filter(item => {
            const searchable = exerciseSearchKey([item.name, item.source_name, item.equipment, item.target].join(' '));
            return terms.every(term => searchable.includes(term));
        });
        count.textContent = matches.length ? `${matches.length} hareket bulundu.` : 'Hareket bulunamadı.';
        for (const item of matches.slice(0, 12)) {
            const option = node('li');
            const button = node('button', item.name);
            button.type = 'button';
            const supportsReps = item.tracking_modes?.includes('repetitions') ?? false;
            button.disabled = !supportsReps;
            const sourceName = item.source_name !== item.name ? item.source_name : '';
            const detail = [sourceName, item.equipment, item.target, supportsReps ? '' : 'Tekrar bazlı değil'].filter(Boolean);
            if (detail.length) button.append(node('small', detail.join(' · ')));
            button.addEventListener('click', () => {
                picked.value = item.id;
                search.value = item.name;
                count.textContent = `Seçildi: ${item.name}`;
                choices.hidden = true;
                search.focus();
            });
            option.append(button);
            choices.append(option);
        }
    });
    search.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !picked.value) {
            event.preventDefault();
            choices.querySelector('button:not(:disabled)')?.focus();
        }
        if (event.key === 'Escape') choices.hidden = true;
    });
    for (const [name, caption, max, initial] of [['sets', 'Set', 10, 3], ['reps', 'Tekrar', 100, 8]]) {
        const input = node('input');
        Object.assign(input, { name, type: 'number', min: 1, max, required: true, value: initial });
        const field = node('label', caption);
        field.append(input);
        row.append(field);
    }
    const remove = node('button', 'Kaldır');
    remove.type = 'button';
    remove.addEventListener('click', () => {
        if (!busy && byId('exercises').children.length > 1) row.remove();
    });
    row.append(remove);
    return row;
}

function renderPerformance(rows) {
    const target = byId('performance');
    if (!rows.length) {
        target.replaceChildren(node('p', 'Henüz set kaydedilmedi.'));
        return;
    }
    const table = node('table');
    const headings = table.createTHead().insertRow();
    for (const caption of ['Tarih', 'Hareket', 'Set', 'Tekrar', 'Ağırlık']) {
        const heading = node('th', caption);
        heading.scope = 'col';
        headings.append(heading);
    }
    const body = table.createTBody();
    for (const result of rows) {
        const row = body.insertRow();
        for (const value of [date.format(new Date(result.date)), result.exercise,
            result.set, result.reps, `${number.format(result.weight_kg)} kg`]) {
            row.insertCell().textContent = value;
        }
    }
    target.replaceChildren(table);
}

async function openMember(member, keepForm = false) {
    const detail = byId('detail');
    const trainer = byId('trainer');
    let data;
    if (home.role === 'trainer') {
        try {
            data = await rpc('gym_trainer_member', { member: member.id });
        } catch (error) {
            if (error.status === 403) {
                detail.hidden = true;
                selected = undefined;
                home = await rpc('gym_staff_home');
                renderMembers();
            }
            throw error;
        }
    }
    selected = member;
    byId('member-title').textContent = member.name;
    byId('membership').replaceChildren(...[
        ['Üyelik durumu', member.status === 'active' ? 'Aktif' : 'Süresi dolmuş'],
        ['Bitiş tarihi', date.format(new Date(member.expires_on))],
        ['Atanmış antrenör', member.trainer ?? 'Atanmamış'],
    ].flatMap(([key, value]) => [node('dt', key), node('dd', value)]));
    trainer.hidden = !data;
    if (data) {
        currentProgram = data.program;
        byId('current').textContent = currentProgram
            ? `${currentProgram.title} · ${currentProgram.exercises.map(item =>
                `${item.name} (${item.sets} × ${item.reps})`).join(', ')}`
            : 'Henüz program yayımlanmadı.';
        renderPerformance(data.performance);
        if (!keepForm) {
            publish.reset();
            byId('exercises').replaceChildren(exerciseRow(), exerciseRow());
            pendingPublish = undefined;
        }
    }
    renderMembers();
    detail.hidden = false;
}

login.addEventListener('submit', event => {
    event.preventDefault();
    void run(async () => {
        const password = login.elements.password.value;
        login.elements.password.value = '';
        const session = await call('/auth/v1/token?grant_type=password', {
            email: login.elements.email.value.trim(), password,
        });
        try {
            home = await call('/rest/v1/rpc/gym_staff_home', {}, session.access_token);
        } catch (error) {
            await call('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {});
            throw error;
        }
        token = session.access_token;
        byId('staff').textContent = `${home.branch} · ${home.name}`;
        byId('list-title').textContent = home.role === 'manager' ? 'Üyeler' : 'Üyelerim';
        byId('entry').hidden = true;
        byId('logout').hidden = false;
        byId('panel').hidden = false;
        renderMembers();
    }, 'Giriş yapılamadı. E-posta ve şifrenizi kontrol edin.');
});
byId('logout').addEventListener('click', () => run(async () => {
    const accessToken = token;
    reset();
    await call('/auth/v1/logout?scope=local', {}, accessToken);
}, 'Panel kapatıldı. Sunucudaki oturum sonlandırılamadı.'));
byId('search').addEventListener('input', renderMembers);
byId('refresh').addEventListener('click', () => run(() => openMember(selected, true), 'Üye bilgileri alınamadı.'));
byId('add').addEventListener('click', () => {
    if (!busy && byId('exercises').children.length < home.catalog.length) byId('exercises').append(exerciseRow());
});
publish.addEventListener('submit', event => {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(publish);
    const ids = fields.getAll('exercise');
    if (ids.some(id => !id)) {
        notice.textContent = 'Her satır için katalog sonuçlarından bir hareket seçin.';
        return;
    }
    if (new Set(ids).size !== ids.length) {
        notice.textContent = 'Her hareketi bir kez ekleyin.';
        return;
    }
    const sets = fields.getAll('sets');
    const reps = fields.getAll('reps');
    const draft = {
        member: selected.id,
        expected_version: currentProgram?.id ?? null,
        program_title: fields.get('title').trim(),
        exercises: ids.map((exercise_id, index) => ({ exercise_id, sets: Number(sets[index]), reps: Number(reps[index]) })),
    };
    const signature = JSON.stringify(draft);
    if (pendingPublish?.signature !== signature) pendingPublish = { signature, id: crypto.randomUUID() };
    void run(async () => {
        currentProgram = await rpc('gym_publish_program', { ...draft, request_id: pendingPublish.id });
        notice.textContent = 'Program yayımlandı.';
        await openMember(selected);
    }, 'Program işlemi tamamlanamadı. Üye detayını yenileyerek yayını kontrol edin.');
});

try {
    config = await fetch('/config.json').then(response => response.json());
    if (config.configured) login.querySelector('button').disabled = false;
    else notice.textContent = 'Infinity Gym staging bağlantısı henüz ayarlanmadı.';
} catch {
    notice.textContent = 'Panel yapılandırması okunamadı.';
}
