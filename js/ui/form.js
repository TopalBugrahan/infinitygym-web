// Form yardımcıları: alan + etiket + hata, 422 alan hatalarını gösterme, kaydedilmemiş değişiklik takibi.
//   const ad = field({ label: 'Ad soyad', name: 'name', required: true });
//   form.append(ad.el);  ad.input.value;  ad.setError('Boş bırakılamaz');
//   const sonuc = applyFieldErrors(err, { name: ad, email: eposta });   // eşleşmeyen mesajlar dizisi döner
//   const takip = trackDirty(form, 'personel-ekle');  ...kaydedilince takip.clear();
import { h, uid } from './dom.js';
import { markDirty, clearDirty } from '../state.js';

export function field({ label, name, type = 'text', value = '', hint, required = false, options, multiline = false, autocomplete, maxlength, placeholder }) {
    const id = uid('f');
    let input;
    if (options) {
        input = h('select', { id, name }, options.map(option => h('option', { value: option.value, text: option.label })));
        input.value = value;
    } else if (multiline) {
        input = h('textarea', { id, name, maxlength, placeholder }, value);
    } else {
        input = h('input', { id, name, type, value, required, autocomplete, maxlength, placeholder });
    }
    const hintEl = hint && h('div', { class: 'field-hint', id: `${id}-hint`, text: hint });
    const errorEl = h('div', { class: 'field-error', id: `${id}-error`, role: 'alert', hidden: true });
    const describedBy = [hintEl && `${id}-hint`, `${id}-error`].filter(Boolean).join(' ');
    input.setAttribute('aria-describedby', describedBy);
    const el = h('div', { class: 'field' }, h('label', { for: id, text: label + (required ? ' *' : '') }), input, hintEl, errorEl);
    return {
        el, input, name,
        setError(message) {
            errorEl.textContent = message ?? '';
            errorEl.hidden = !message;
            if (message) input.setAttribute('aria-invalid', 'true');
            else input.removeAttribute('aria-invalid');
        },
        clearError() { this.setError(null); },
    };
}

/** 422 hatasındaki alan mesajlarını alanlara yazar. Eşleşmeyenleri (genel mesajlar) dizi olarak döner. */
export function applyFieldErrors(error, fields) {
    const unmatched = [];
    for (const item of Object.values(fields)) item.clearError();
    for (const [name, reason] of Object.entries(error?.fields ?? {})) {
        if (fields[name]) fields[name].setError(reason);
        else unmatched.push(`${name}: ${reason}`);
    }
    const first = Object.values(fields).find(item => item.input.getAttribute('aria-invalid') === 'true');
    first?.input.focus();
    return unmatched;
}

/** Formda değişiklik olunca "kaydedilmemiş" sayılır (js/state.js). Router rota değişiminde uyarır. */
export function trackDirty(form, key) {
    const mark = () => markDirty(key);
    form.addEventListener('input', mark);
    form.addEventListener('change', mark);
    return { clear: () => clearDirty(key), key };
}

export function formValues(form) {
    return Object.fromEntries(new FormData(form).entries());
}
