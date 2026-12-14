// Kurulum sihirbazı (#/kurulum, yalnızca owner). GB 3.6: işletme adı -> şubeler (zorunlu) -> yöneticiler -> ekip (isteğe bağlı).
// İlerleme SAKLANMAZ: her adımda gym_setup_state / gym_branch_list yeniden okunur. "Şubeyi ben yöneteceğim" seçimi de kaydedilmez
// (yöneticisi olmayan şube zaten "Owner yönetiyor" görünür).
// Açılış adımı: ?adim=isim|subeler|yoneticiler|ekip (Dashboard'daki "Kurulumu tamamla" kartı için), yoksa gym_setup_state.current_step.
import { state, isOwner } from '../state.js';
import { go } from '../router.js';
import { h } from '../ui/dom.js';
import { badge } from '../ui/badge.js';
import { field } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { errorView } from '../ui/error.js';
import { withBusy } from '../ui/busy-button.js';
import { showLoading } from '../ui/skeleton.js';
import { getSetupState, listBranches, branchForm, businessTimezone, saveSettings, refreshSession, pickManager, showFieldErrors } from './sube-ortak.js';

const STEPS = [
    { key: 'isim', label: 'İşletme', required: true },
    { key: 'subeler', label: 'Şubeler', required: true },
    { key: 'yoneticiler', label: 'Yöneticiler', required: false },
    { key: 'ekip', label: 'Ekip', required: false },
];
const FIRST_STEP = { business_info: 'isim', branches: 'subeler', done: 'yoneticiler' };

export default async function render({ container, query }) {
    if (!isOwner()) { container.append(errorView({ kind: 'forbidden', code: 'owner_only' })); return undefined; }

    const root = h('div', { class: 'wizard' });
    const card = h('div', {});
    container.append(h('div', { class: 'wizard-wrap' }, root));

    let setup;
    let branches = [];
    let step;
    let defaultTimezone = 'Europe/Istanbul';
    const choices = new Map();   // şube kimliği -> 'owner' | 'assign' (yalnızca ekranda; saklanmaz)

    async function reloadData() {
        [setup, branches] = await Promise.all([getSetupState(), listBranches(false)]);
    }

    async function show(next) {
        step = next;
        root.replaceChildren(header(), stepper(), card);
        card.replaceChildren();
        const stop = showLoading(card);
        try {
            await reloadData();
        } catch (error) {
            stop();
            card.replaceChildren(errorView(error, { onRetry: () => show(step) }));
            return;
        }
        stop();
        root.replaceChildren(header(), stepper(), card);
        card.replaceChildren(...({ isim: stepName, subeler: stepBranches, yoneticiler: stepManagers, ekip: stepTeam }[step])().flat().filter(Boolean));
        card.querySelector('h2')?.setAttribute('tabindex', '-1');
        card.querySelector('h2')?.focus();
    }

    const header = () => h('header', { class: 'wizard-head' },
        h('div', {}, h('p', { class: 'brand-line', text: '∞ Infinity Gym' }), h('h1', { text: 'Kurulum' })),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Çıkış', on: { click: () => state.actions?.logout?.() } }));

    function stepper() {
        const index = STEPS.findIndex(item => item.key === step);
        return h('ol', { class: 'stepper', 'aria-label': 'Kurulum adımları' }, STEPS.map((item, position) => {
            const reachable = position <= 1 ? (position === 0 || Boolean(setup?.business?.name)) : Boolean(setup?.completed);
            const label = h('span', { class: 'step-label', text: `${position + 1}. ${item.label}${item.required ? '' : ' (isteğe bağlı)'}` });
            return h('li', { class: 'step', 'aria-current': position === index ? 'step' : null, dataset: { state: position < index ? 'done' : position === index ? 'current' : 'todo' } },
                reachable && position !== index ? h('button', { class: 'step-link', type: 'button', on: { click: () => show(item.key) } }, label) : label);
        }));
    }

    const nav = (...buttons) => h('div', { class: 'form-actions' }, buttons);
    const backTo = key => h('button', { class: 'btn', type: 'button', text: 'Geri', on: { click: () => show(key) } });
    const finish = label => h('button', { class: 'btn btn-primary', type: 'button', text: label, on: { click: () => go('#/dashboard') } });

    /* ----- 1. İşletme ----- */
    function stepName() {
        const name = field({ label: 'İşletme (marka) adı', name: 'name', required: true, maxlength: 80, value: setup.business.name ?? '', hint: 'Panelde ve üye uygulamasında görünür. Sonra Ayarlar sayfasından değiştirebilirsiniz.', autocomplete: 'organization' });
        const submit = h('button', { class: 'btn btn-primary', type: 'submit', 'data-save': '', text: 'Devam' });
        const form = h('form', { novalidate: true }, name.el, nav(submit));
        form.addEventListener('submit', event => {
            event.preventDefault();
            void withBusy(submit, async () => {
                const value = name.input.value.trim();
                name.clearError();
                if (!value) { name.setError('İşletme adı boş bırakılamaz.'); name.input.focus(); return; }
                if (value.length > 80) { name.setError('İşletme adı en çok 80 karakter olabilir.'); name.input.focus(); return; }
                try {
                    if (value !== setup.business.name) await saveSettings({ name: value });
                    await refreshSession().catch(() => {});
                    await show('subeler');
                } catch (error) {
                    if (error.kind === 'validation') {
                        const rest = showFieldErrors(error, { name });
                        if (rest.length) toast.error(error.userMessage);
                    } else toast.error(error.userMessage);
                }
            });
        });
        return [h('h2', { text: 'Adım 1 · İşletme bilgisi' }), h('p', { text: 'İşletmenizin adını yazın. Bu adım zorunludur.' }), form];
    }

    /* ----- 2. Şubeler ----- */
    function stepBranches() {
        const list = branches.length
            ? h('ul', { class: 'picker-list', 'aria-label': 'Eklenen şubeler' }, branches.map(branch => h('li', { class: 'picker-item' },
                h('div', { class: 'picker-who' }, h('strong', { text: branch.name }), h('span', { class: 'field-hint', text: [branch.address, branch.timezone].filter(Boolean).join(' · ') })),
                badge('Eklendi', 'ok'))))
            : h('p', { class: 'inline-note info', text: 'Henüz şube eklenmedi. Devam etmek için en az bir şube ekleyin.' });
        const form = branchForm({
            defaultTimezone,
            submitLabel: branches.length ? 'Bir şube daha ekle' : 'Şubeyi ekle',
            onSaved: async saved => {
                toast.success(`${saved.name} şubesi eklendi.`);
                await refreshSession().catch(() => {});
                await show('subeler');
            },
        });
        const next = h('button', { class: 'btn btn-primary', type: 'button', disabled: !setup.completed, text: 'Devam', on: { click: () => show('yoneticiler') } });
        return [
            h('h2', { text: 'Adım 2 · Şubeler' }),
            h('p', { text: 'En az bir şube ekleyin. Aynı ekranda birden fazla şube ekleyebilirsiniz.' }),
            list,
            h('h3', { text: branches.length ? 'Başka bir şube ekle' : 'İlk şubenizi ekleyin' }),
            form,
            nav(backTo('isim'), next),
            !setup.completed && h('p', { class: 'field-hint', text: 'Şube eklemeden kurulum bitmez.' }),
        ];
    }

    /* ----- 3. Yöneticiler (isteğe bağlı) ----- */
    function stepManagers() {
        const single = branches.length === 1;
        const rows = branches.map(branch => {
            const hasManagers = branch.managers.length > 0;
            const choice = choices.get(branch.id) ?? 'owner';
            const name = `yonetim-${branch.id}`;
            const assignBox = h('div', { class: 'assign-box', hidden: choice !== 'assign' || hasManagers },
                h('button', { class: 'btn', type: 'button', text: 'Yönetici seç', on: { click: async () => {
                    const assignment = await pickManager({ branch });
                    if (assignment) { toast.success('Şube yöneticisi atandı.'); await show('yoneticiler'); }
                } } }));
            const radio = (value, text) => h('label', { class: 'radio-row' },
                h('input', { type: 'radio', name, value, checked: choice === value, on: { change: () => { choices.set(branch.id, value); assignBox.hidden = value !== 'assign'; } } }), text);
            return h('fieldset', { class: 'branch-choice' },
                h('legend', { text: branch.name }),
                hasManagers
                    ? h('p', {}, 'Yönetici: ', h('span', { class: 'chip-row' }, branch.managers.map(item => badge(item.name, 'accent'))), h('a', { class: 'step-aside', href: `#/subeler/${encodeURIComponent(branch.id)}`, text: 'Şube detayı' }))
                    : [radio('owner', 'Şubeyi ben yöneteceğim'), radio('assign', 'Yöneticiyi şimdi ata'), assignBox]);
        });
        return [
            h('h2', { text: 'Adım 3 · Şube yöneticileri' }),
            h('p', { text: 'Bu adım isteğe bağlıdır. Yönetici atamazsanız şubeyi siz yönetirsiniz; şube listesinde "Owner yönetiyor" yazar.' }),
            single && h('p', { class: 'field-hint', text: 'Tek şubeli işletmede genellikle şubeyi owner yönetir.' }),
            ...rows,
            nav(backTo('subeler'), h('button', { class: 'btn btn-primary', type: 'button', text: 'Devam', on: { click: () => show('ekip') } })),
        ];
    }

    /* ----- 4. Ekip (isteğe bağlı) ----- */
    function stepTeam() {
        const has = setup.optional?.team?.has_staff_besides_owner;
        return [
            h('h2', { text: 'Adım 4 · Ekip' }),
            h('p', { text: 'Resepsiyon ve antrenörlerinizi ekleyebilirsiniz. Bu adım isteğe bağlıdır, atlayabilirsiniz.' }),
            has
                ? h('p', { class: 'inline-note info', role: 'status', text: 'Ekibinizde en az bir kişi var.' })
                : h('p', { class: 'field-hint', text: 'Henüz sizden başka kimse eklenmedi.' }),
            h('div', { class: 'form-actions' }, h('a', { class: 'btn', href: '#/personel/yeni', text: 'Personel ekle' })),
            h('p', { class: 'field-hint', text: 'Personel ekleyip döndüğünüzde Dashboard\'daki "Kurulumu tamamla" kartından bu ekrana geri gelebilirsiniz.' }),
            nav(backTo('yoneticiler'), finish('Kurulumu bitir')),
        ];
    }

    try { defaultTimezone = await businessTimezone(); } catch { /* varsayılan */ }
    const wanted = STEPS.find(item => item.key === query?.adim)?.key;
    let first = wanted;
    try {
        const initial = await getSetupState();
        const natural = FIRST_STEP[initial.current_step] ?? 'isim';
        // Zorunlu kısım bitmediyse istenen adım ne olursa olsun eksik adımdan başlanır.
        first = !initial.completed || !wanted ? natural : wanted;
    } catch (error) {
        container.replaceChildren(errorView(error, { onRetry: () => go('#/kurulum') }));
        return undefined;
    }
    await show(first ?? 'isim');
    return undefined;
}
