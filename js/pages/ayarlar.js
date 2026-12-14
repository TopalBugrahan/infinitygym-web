// İşletme ayarları (#/ayarlar, yalnızca owner). GB 5.12, 1. aşama alanları. gym_save_business_settings kısmi güncelleme alır:
// yalnızca değişen anahtarlar `changes` ile gönderilir. KVKK ve yetki şablonları bu aşamada yer tutucudur.
import { isOwner } from '../state.js';
import { api } from '../api/client.js';
import { h, uid } from '../ui/dom.js';
import { field, trackDirty } from '../ui/form.js';
import { toast } from '../ui/toast.js';
import { errorView } from '../ui/error.js';
import { withBusy } from '../ui/busy-button.js';
import { loadView } from '../ui/view.js';
import { saveSettings, refreshSession, timezoneOptions, showFieldErrors } from './sube-ortak.js';

const REQUIRED_OPTIONS = [
    ['email', 'E-posta'], ['birth_date', 'Doğum tarihi'], ['gender', 'Cinsiyet'], ['emergency_contact', 'Acil durumda aranacak kişi'], ['source_member_no', 'Eski üye numarası'],
];
const DUPLICATE_OPTIONS = [['phone', 'Telefon'], ['name_birth_date', 'Ad, soyad ve doğum tarihi']];

/** Onay kutusu grubu; alan nesnesi gibi davranır (setError / input / clearError). */
function checkGroup({ legend, name, options, selected, hint }) {
    const errorId = uid('cg');
    const boxes = options.map(([value, label]) => h('label', { class: 'check-row' },
        h('input', { type: 'checkbox', name, value, checked: selected.includes(value), 'aria-describedby': errorId }), label));
    const error = h('div', { class: 'field-error', id: errorId, role: 'alert', hidden: true });
    const el = h('fieldset', { class: 'check-group' }, h('legend', { text: legend }), hint && h('div', { class: 'field-hint', text: hint }), boxes, error);
    const inputs = () => [...el.querySelectorAll('input')];
    return {
        el, name,
        get input() { return inputs()[0]; },
        value: () => inputs().filter(item => item.checked).map(item => item.value),
        setError(message) {
            error.textContent = message ?? '';
            error.hidden = !message;
            if (message) inputs()[0].setAttribute('aria-invalid', 'true'); else inputs()[0].removeAttribute('aria-invalid');
        },
        clearError() { this.setError(null); },
    };
}

const sameSet = (a, b) => a.length === b.length && [...a].sort().every((value, index) => value === [...b].sort()[index]);

export default function render({ container }) {
    if (!isOwner()) { container.append(errorView({ kind: 'forbidden', code: 'owner_only' })); return undefined; }
    const body = h('div', {});
    container.append(h('div', { class: 'page-head' }, h('h1', { text: 'İşletme ayarları' })), body);
    let tracker = null;

    void loadView(body, () => api.rpc('gym_business_settings'), {
        render: settings => { tracker = draw(settings); },
    });
    return () => tracker?.clear();

    function draw(initial) {
        let saved = initial;
        const num = (label, name, value, min, max, hint) => {
            const item = field({ label, name, type: 'number', value: String(value ?? ''), hint, required: true });
            item.input.min = String(min); item.input.max = String(max); item.input.step = '1'; item.input.inputMode = 'numeric';
            return item;
        };
        const fields = {
            name: field({ label: 'İşletme (marka) adı', name: 'name', required: true, maxlength: 80, value: initial.name ?? '', hint: 'Panelde ve üye uygulamasında görünür.' }),
            logo_url: field({ label: 'Logo adresi', name: 'logo_url', type: 'url', maxlength: 500, value: initial.logo_url ?? '', hint: 'İsteğe bağlı. Yalnızca https:// ile başlayan adres. Boş bırakırsanız logo kullanılmaz.', placeholder: 'https://' }),
            currency: field({ label: 'Para birimi', name: 'currency', maxlength: 3, value: initial.currency ?? 'TRY', hint: '3 büyük harf. Örnek: TRY, EUR, USD.' }),
            default_timezone: field({ label: 'Varsayılan takvim bölgesi', name: 'default_timezone', options: timezoneOptions(initial.default_timezone), value: initial.default_timezone, hint: 'Yeni eklenen şubeler için ön değer olur. Mevcut şubeleri değiştirmez.' }),
            lock_timeout_minutes: num('Ekran kilidi süresi (dakika)', 'lock_timeout_minutes', initial.lock_timeout_minutes, 1, 240, 'Panel bu kadar süre kullanılmazsa kilitlenir (1–240). Yeni süre kişilerin bir sonraki girişinde geçerli olur.'),
            temp_password_valid_hours: num('Geçici şifrenin geçerlilik süresi (saat)', 'temp_password_valid_hours', initial.temp_password_valid_hours, 1, 720, 'Yeni personele verilen geçici şifre bu süre içinde değiştirilmezse geçersiz olur (1–720).'),
            required_member_fields: checkGroup({ legend: 'Üye kayıt formunda zorunlu olacak alanlar', name: 'required_member_fields', options: REQUIRED_OPTIONS, selected: initial.required_member_fields ?? [], hint: 'Ad, soyad ve telefon her zaman zorunludur.' }),
            duplicate_check_fields: checkGroup({ legend: 'Mükerrer kayıt kontrolünde bakılacak alanlar', name: 'duplicate_check_fields', options: DUPLICATE_OPTIONS, selected: initial.duplicate_check_fields ?? [], hint: 'En az biri seçili olmalı.' }),
        };
        fields.currency.input.addEventListener('input', () => { fields.currency.input.value = fields.currency.input.value.toUpperCase(); });

        const section = (title, ...items) => h('section', { class: 'card' }, h('h2', { text: title }), items);
        const submit = h('button', { class: 'btn btn-primary', type: 'submit', 'data-save': '', text: 'Kaydet' });
        const general = h('div', { class: 'field-error', role: 'alert', hidden: true });
        const form = h('form', { class: 'settings-form', novalidate: true },
            section('Marka', fields.name.el, fields.logo_url.el),
            section('Bölge', fields.currency.el, fields.default_timezone.el),
            section('Güvenlik', fields.lock_timeout_minutes.el, fields.temp_password_valid_hours.el),
            section('Üyelik', fields.required_member_fields.el, fields.duplicate_check_fields.el),
            h('section', { class: 'card card-disabled', 'aria-labelledby': 'kvkk-title' },
                h('h2', { id: 'kvkk-title', text: 'KVKK' }),
                h('p', { class: 'field-hint', text: '2. aşamada etkinleşir. Aydınlatma metni, anonimleştirme süresi ve KVKK talepleri bu bölümden yönetilecek.' }),
                h('p', {}, h('button', { class: 'btn', type: 'button', disabled: true, text: 'Aydınlatma metnini düzenle' }))),
            h('section', { class: 'card card-disabled', 'aria-labelledby': 'tpl-title' },
                h('h2', { id: 'tpl-title', text: 'Yetki şablonları' }),
                h('p', { class: 'field-hint', text: 'Unvan şablonlarını düzenleme sonraki görevde eklenecek. Şu anki şablonlar geçerlidir.' })),
            general,
            h('div', { class: 'form-actions sticky-actions' }, submit));
        const tracking = trackDirty(form, 'ayarlar');
        body.append(form);

        function validate() {
            let ok = true;
            const fail = (item, message) => { item.setError(message); if (ok) item.input.focus(); ok = false; };
            Object.values(fields).forEach(item => item.clearError());
            const name = fields.name.input.value.trim();
            if (!name) fail(fields.name, 'İşletme adı boş bırakılamaz.');
            else if (name.length > 80) fail(fields.name, 'İşletme adı en çok 80 karakter olabilir.');
            const logo = fields.logo_url.input.value.trim();
            if (logo && (!/^https:\/\/\S+$/i.test(logo) || logo.length > 500)) fail(fields.logo_url, 'Logo adresi https:// ile başlamalı ve en çok 500 karakter olmalı.');
            if (!/^[A-Z]{3}$/.test(fields.currency.input.value.trim())) fail(fields.currency, 'Para birimi 3 büyük harf olmalı. Örnek: TRY');
            const lock = Number(fields.lock_timeout_minutes.input.value);
            if (!Number.isInteger(lock) || lock < 1 || lock > 240) fail(fields.lock_timeout_minutes, 'Ekran kilidi süresi 1 ile 240 dakika arasında olmalı.');
            const temp = Number(fields.temp_password_valid_hours.input.value);
            if (!Number.isInteger(temp) || temp < 1 || temp > 720) fail(fields.temp_password_valid_hours, 'Geçici şifre süresi 1 ile 720 saat arasında olmalı.');
            if (fields.duplicate_check_fields.value().length === 0) fail(fields.duplicate_check_fields, 'En az bir alan seçili olmalı.');
            return ok;
        }

        function collect() {
            const logo = fields.logo_url.input.value.trim();
            const next = {
                name: fields.name.input.value.trim(),
                logo_url: logo || null,
                currency: fields.currency.input.value.trim(),
                default_timezone: fields.default_timezone.input.value,
                lock_timeout_minutes: Number(fields.lock_timeout_minutes.input.value),
                temp_password_valid_hours: Number(fields.temp_password_valid_hours.input.value),
                required_member_fields: fields.required_member_fields.value(),
                duplicate_check_fields: fields.duplicate_check_fields.value(),
            };
            const changes = {};
            for (const [key, value] of Object.entries(next)) {
                const before = saved[key] ?? null;
                const equal = Array.isArray(value) ? sameSet(value, before ?? []) : value === before;
                if (!equal) changes[key] = value;
            }
            return changes;
        }

        form.addEventListener('submit', event => {
            event.preventDefault();
            void withBusy(submit, async () => {
                general.hidden = true;
                if (!validate()) return;
                const changes = collect();
                if (!Object.keys(changes).length) { toast.info('Değişiklik yok.'); return; }
                try {
                    saved = await saveSettings(changes);
                    tracking.clear();
                    toast.success('Ayarlar kaydedildi.');
                    if ('lock_timeout_minutes' in changes) toast.info('Yeni ekran kilidi süresi kişilerin bir sonraki girişinde geçerli olur.');
                    await refreshSession().catch(() => {});
                } catch (error) {
                    if (error.kind === 'validation' || error.code === 'invalid_permission') {
                        const rest = showFieldErrors(error, fields);
                        if (rest.length || !Object.keys(error.fields ?? {}).length) { general.textContent = error.userMessage; general.hidden = false; }
                    } else toast.error(error.userMessage);
                }
            });
        });
        return tracking;
    }
}
