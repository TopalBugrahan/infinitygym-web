// #/uyelerim · Üyelerim (W1.7). Bugünkü antrenör akışı: atanmış üyeler, program yayını, performans tablosu.
// Yalnızca korunan mevcut uçlar çağrılır (API-Sozlesmesi.md bölüm 7.1): gym_staff_home, gym_trainer_member, gym_publish_program.
import { api } from '../api/client.js';
import { state, markDirty, clearDirty } from '../state.js';
import { h, uid } from '../ui/dom.js';
import { loadView } from '../ui/view.js';
import { withBusy } from '../ui/busy-button.js';
import { toast } from '../ui/toast.js';
import { badge } from '../ui/badge.js';
import { dataTable } from '../ui/table.js';

const DIRTY_KEY = 'uyelerim-program';
const MAX_EXERCISES = 10;   // gym_publish_program: 1-10 hareket
const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'Europe/Istanbul' });
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

const TEXT = {
    forbidden: 'Bu işlem için yetkiniz yok.',
    conflict: 'Bu üyeye yeni bir program yayımlandı. Üye detayını yenileyin.',
    openFailed: 'Üye bilgileri alınamadı.',
    publishFailed: 'Program işlemi tamamlanamadı. Üye detayını yenileyerek yayını kontrol edin.',
};

function loadStyle() {
    if (document.querySelector('link[data-page="uyelerim"]')) return Promise.resolve();
    return new Promise(resolve => {
        const link = h('link', { rel: 'stylesheet', href: './css/uyelerim.css', 'data-page': 'uyelerim' });
        link.addEventListener('load', resolve, { once: true });
        link.addEventListener('error', resolve, { once: true });
        document.head.append(link);
    });
}

/** Katalog araması için: küçük harf, aksan işaretleri ve noktasız ı normalleştirilir. */
export function exerciseSearchKey(value) {
    return String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ı', 'i');
}

const homeArgs = () => (state.branchId && !state.allBranches ? { branch: state.branchId } : {});

/** Bu kişiye atanmış üyeler. Antrenör rolünde sunucu zaten yalnızca atanmışları döner; yönetici rolünde adla süzülür. */
function assignedMembers(home) {
    return home.role === 'trainer' ? home.members : home.members.filter(member => member.trainer === home.name);
}

export default async function render({ container }) {
    await loadStyle();
    const root = h('div');
    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'Üyelerim' })), root);

    let home;
    let selected;
    let currentProgram;
    let pendingPublish;
    let busy = false;
    let dead = false;
    let detail = null;   // { box, data, form, exercises, notice }
    let listBox;
    let searchInput;

    const reloadAll = () => {
        selected = undefined;
        currentProgram = undefined;
        pendingPublish = undefined;
        detail = null;
        clearDirty(DIRTY_KEY);
        return loadView(root, () => api.rpc('gym_staff_home', homeArgs()), {
            isEmpty: data => assignedMembers(data).length === 0,
            empty: () => ({ icon: '🏋️', title: 'Size atanmış üye yok', message: 'Üye size atandığında burada görünür.' }),
            render: data => { home = data; build(root); },
        });
    };

    /** 403: yetki değişmiş olabilir; liste yeniden yüklenir. */
    const onForbidden = () => {
        toast.error(TEXT.forbidden);
        return reloadAll();
    };

    function build(target) {
        searchInput = h('input', { type: 'search', id: uid('uye-ara'), placeholder: 'Üyenin adı', autocomplete: 'off' });
        searchInput.addEventListener('input', renderMembers);
        listBox = h('ul', { class: 'member-list' });
        const detailBox = h('section', { class: 'card', 'aria-labelledby': 'member-title', hidden: true });
        detail = { host: detailBox };
        target.replaceChildren(h('div', { class: 'uyelerim' },
            h('section', { class: 'card' },
                h('h2', { text: 'Üyelerim' }),
                h('label', { class: 'search-field' }, 'Üye ara', searchInput),
                listBox),
            detailBox));
        renderMembers();
    }

    function renderMembers() {
        const term = searchInput.value.trim().toLocaleLowerCase('tr');
        const matches = assignedMembers(home).filter(member => member.name.toLocaleLowerCase('tr').includes(term));
        listBox.replaceChildren(...matches.map(member => {
            const button = h('button', { type: 'button', text: member.name, 'aria-pressed': String(selected?.id === member.id) });
            button.addEventListener('click', () => {
                if (!busy) void openMember(member);
            });
            return h('li', {}, button);
        }));
        if (!matches.length) listBox.append(h('li', { class: 'member-empty', text: 'Üye bulunamadı.' }));
    }

    function exerciseRow() {
        const search = h('input', { type: 'search', placeholder: 'Örn. goblet squat', autocomplete: 'off' });
        const picked = h('input', { type: 'hidden', name: 'exercise' });
        const choices = h('ul', { class: 'exercise-choices', 'aria-label': 'Katalog sonuçları', hidden: true });
        const count = h('span', { class: 'exercise-search-status', role: 'status' });
        const picker = h('div', { class: 'exercise-picker' }, h('label', {}, 'Katalogda hareket ara', search), picked, count, choices);
        const row = h('div', { class: 'exercise' }, picker);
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
                const supportsReps = item.tracking_modes?.includes('repetitions') ?? false;
                const sourceName = item.source_name !== item.name ? item.source_name : '';
                const info = [sourceName, item.equipment, item.target, supportsReps ? '' : 'Tekrar bazlı değil'].filter(Boolean);
                const button = h('button', { type: 'button', disabled: !supportsReps }, h('span', { text: item.name }), info.length > 0 && h('small', { text: info.join(' · ') }));
                button.addEventListener('click', () => {
                    picked.value = item.id;
                    search.value = item.name;
                    count.textContent = `Seçildi: ${item.name}`;
                    choices.hidden = true;
                    search.focus();
                });
                choices.append(h('li', {}, button));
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
            row.append(h('label', {}, caption, h('input', { name, type: 'number', min: 1, max, required: true, value: initial })));
        }
        row.append(h('button', {
            class: 'btn btn-sm', type: 'button', text: 'Kaldır',
            on: { click: () => { if (!busy && detail.exercises.children.length > 1) row.remove(); } },
        }));
        return row;
    }

    function performanceView(rows) {
        if (!rows.length) return h('p', { text: 'Henüz set kaydedilmedi.' });
        return dataTable({
            caption: 'Kaydedilen performans',
            columns: [
                { label: 'Tarih', render: row => date.format(new Date(row.date)) },
                { label: 'Hareket', key: 'exercise' },
                { label: 'Set', key: 'set', align: 'end' },
                { label: 'Tekrar', key: 'reps', align: 'end' },
                { label: 'Ağırlık', align: 'end', render: row => `${number.format(row.weight_kg ?? 0)} kg` },
            ],
            rows,
        });
    }

    /** Program ve performans alanı. Form bu alandan bağımsızdır; Yenile formu silmez. */
    function loadMemberData(member) {
        return loadView(detail.dataBox, async () => {
            try {
                return await api.rpc('gym_trainer_member', { member: member.id });
            } catch (error) {
                if (error.kind === 'forbidden') void onForbidden();
                throw error;
            }
        }, {
            render: data => {
                currentProgram = data.program;
                detail.dataBox.append(
                    h('p', { 'data-testid': 'current-program', text: currentProgram
                        ? `${currentProgram.title} · ${currentProgram.exercises.map(item => `${item.name} (${item.sets} × ${item.reps})`).join(', ')}`
                        : 'Henüz program yayımlanmadı.' }),
                );
                detail.performanceBox.replaceChildren(performanceView(data.performance));
            },
        });
    }

    async function openMember(member) {
        selected = member;
        pendingPublish = undefined;
        clearDirty(DIRTY_KEY);
        currentProgram = undefined;
        renderMembers();
        const host = detail.host;
        const dataBox = h('div', { 'aria-live': 'polite' });
        const performanceBox = h('div');
        const exercises = h('div');
        const notice = h('p', { class: 'inline-note', role: 'status', hidden: true });
        detail = { host, dataBox, performanceBox, exercises, notice };
        const canPublish = home.catalog.length > 0;
        const refresh = h('button', { class: 'btn btn-sm', type: 'button', text: 'Yenile' });
        refresh.addEventListener('click', () => {
            if (!busy) void withBusy(refresh, () => loadMemberData(member));
        });
        const submit = h('button', { class: 'btn btn-primary', type: 'submit', text: 'Programı yayımla' });
        const titleInput = h('input', { name: 'title', type: 'text', required: true, maxlength: 80 });
        const add = h('button', { class: 'btn', type: 'button', text: 'Hareket ekle' });
        add.addEventListener('click', () => {
            if (!busy && exercises.children.length < Math.min(MAX_EXERCISES, home.catalog.length)) exercises.append(exerciseRow());
        });
        const form = h('form', {},
            h('label', {}, 'Program adı', titleInput),
            exercises, h('div', { class: 'form-buttons' }, add, submit));
        exercises.append(exerciseRow(), exerciseRow());
        form.addEventListener('input', () => markDirty(DIRTY_KEY));
        form.addEventListener('submit', event => {
            event.preventDefault();
            if (!busy) void withBusy(submit, () => publish(form, notice));
        });
        host.hidden = false;
        host.replaceChildren(
            h('h2', { id: 'member-title', text: member.name }),
            h('dl', {}, [
                ['Üyelik durumu', member.status === 'active' ? badge('Aktif', 'ok') : badge('Süresi dolmuş', 'warn')],
                ['Bitiş tarihi', member.expires_on ? date.format(new Date(member.expires_on)) : '-'],
                ['Atanmış antrenör', member.trainer ?? 'Atanmamış'],
            ].flatMap(([key, value]) => [h('dt', { text: key }), h('dd', {}, value)])),
            h('div', { class: 'section-title' }, h('h3', { text: 'Antrenman programı' }), refresh),
            dataBox,
            notice,
            canPublish ? form : h('p', { class: 'field-hint', text: 'Hareket kataloğu bulunamadığı için bu ekranda program yayımlanamaz.' }),
            h('h3', { text: 'Kaydedilen performans' }),
            performanceBox,
        );
        busy = true;
        try {
            await loadMemberData(member);
        } finally {
            busy = false;
        }
    }

    function say(message, tone = 'warn') {
        detail.notice.hidden = false;
        detail.notice.textContent = message;
        detail.notice.className = `inline-note ${tone === 'warn' ? '' : 'info'}`.trim();
    }

    async function publish(form, notice) {
        notice.hidden = true;
        const fields = new FormData(form);
        const ids = fields.getAll('exercise');
        if (ids.some(id => !id)) return say('Her satır için katalog sonuçlarından bir hareket seçin.');
        if (new Set(ids).size !== ids.length) return say('Her hareketi bir kez ekleyin.');
        const sets = fields.getAll('sets');
        const reps = fields.getAll('reps');
        const draft = {
            member: selected.id,
            expected_version: currentProgram?.id ?? null,
            program_title: String(fields.get('title')).trim(),
            exercises: ids.map((exercise_id, index) => ({ exercise_id, sets: Number(sets[index]), reps: Number(reps[index]) })),
        };
        // Aynı taslak aynı request_id ile gider (çift tıklama, yeniden deneme); taslak değişirse yeni kimlik üretilir.
        const signature = JSON.stringify(draft);
        if (pendingPublish?.signature !== signature) pendingPublish = { signature, id: api.newRequestId() };
        const member = selected;
        busy = true;
        try {
            currentProgram = await api.rpc('gym_publish_program', { ...draft, request_id: pendingPublish.id });
        } catch (error) {
            busy = false;
            if (dead || error.kind === 'session') return undefined;
            if (error.kind === 'forbidden') return onForbidden();
            if (error.kind === 'conflict') {
                toast.error(TEXT.conflict, { duration: 0, action: { label: 'Yenile', onClick: () => { if (selected === member) void loadMemberData(member); } } });
                return say(TEXT.conflict);
            }
            return say(TEXT.publishFailed);
        }
        busy = false;
        toast.success('Program yayımlandı.');
        pendingPublish = undefined;
        clearDirty(DIRTY_KEY);
        await openMember(member);
        return undefined;
    }

    await reloadAll();
    return () => {
        dead = true;
        clearDirty(DIRTY_KEY);
    };
}
