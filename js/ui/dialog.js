// Pencere ve onay. Yerleşik <dialog> kullanır: odak pencerede kalır, Esc kapatır, kapanınca odak geri döner.
//   const tamam = await confirmDialog({ title: 'Üyelik iptal edilsin mi?', message: '...', confirmLabel: 'İptal et', danger: true });
//   await alertDialog({ title: 'Bilgi', message: '...' });
//   const deger = await openDialog({ title, body: Node|string, actions: [{ label, value, variant }], dismissValue });
import { h } from './dom.js';

export function openDialog({ title, body, actions, dismissValue = null, dismissable = true }) {
    return new Promise(resolve => {
        const heading = h('h2', { text: title });
        const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': undefined });
        heading.id = `dlg-${Math.random().toString(36).slice(2)}`;
        dialog.setAttribute('aria-labelledby', heading.id);
        const content = h('div', { class: 'dialog-body' }, heading, typeof body === 'string' ? h('p', { text: body }) : body);
        let result = dismissValue;
        const buttons = actions.map(action => h('button', {
            class: `btn ${action.variant ? `btn-${action.variant}` : ''}`.trim(), type: 'button', text: action.label,
            on: { click: () => { result = action.value; dialog.close(); } },
        }));
        dialog.append(content, h('div', { class: 'dialog-actions' }, buttons));
        dialog.addEventListener('cancel', event => {
            if (!dismissable) event.preventDefault();
        });
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(result);
        });
        document.body.append(dialog);
        dialog.showModal();
        // Güvenli varsayılan: yıkıcı olmayan (son) seçenek yerine ilk düğmeye değil, vazgeç düğmesine odaklan.
        (buttons.find((_, index) => actions[index].autofocus) ?? buttons[0])?.focus();
    });
}

export function confirmDialog({ title, message, confirmLabel = 'Evet', cancelLabel = 'Vazgeç', danger = false }) {
    return openDialog({
        title,
        body: message,
        dismissValue: false,
        actions: [
            { label: cancelLabel, value: false, autofocus: true },
            { label: confirmLabel, value: true, variant: danger ? 'danger' : 'primary' },
        ],
    });
}

export function alertDialog({ title, message, okLabel = 'Tamam' }) {
    return openDialog({ title, body: message, actions: [{ label: okLabel, value: true, variant: 'primary' }], dismissValue: true });
}
