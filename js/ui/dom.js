// Küçük DOM yardımcısı. Kullanıcı verisi asla innerHTML ile basılmaz; metinler her zaman textContent'tir.

/**
 * h('button', { class: 'btn', type: 'button', on: { click: fn } }, 'Metin', altOgeler)
 * Özel anahtarlar: class, text, on (olay dinleyicileri), dataset. Diğerleri attribute olur (true -> boş değer, false/null -> yok).
 * "on..." adlı attribute (inline event handler) yasaktır.
 */
export function h(tag, props = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(props ?? {})) {
        if (value == null || value === false) continue;
        if (key === 'class') element.className = value;
        else if (key === 'text') element.textContent = value;
        else if (key === 'on') for (const [type, listener] of Object.entries(value)) element.addEventListener(type, listener);
        else if (key === 'dataset') Object.assign(element.dataset, value);
        else if (/^on/i.test(key)) throw new Error('Inline event handler yasak: ' + key);
        else element.setAttribute(key, value === true ? '' : String(value));
    }
    append(element, children);
    return element;
}

export function append(parent, children) {
    for (const child of children.flat(Infinity)) {
        if (child == null || child === false) continue;
        parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return parent;
}

let counter = 0;
/** Etiket-alan eşleştirmesi için sayfa içinde benzersiz kimlik üretir. */
export function uid(prefix = 'id') {
    counter += 1;
    return `${prefix}-${counter}`;
}

/** Bir kapsayıcının içeriğini verilen düğümlerle değiştirir. */
export function mount(container, ...nodes) {
    container.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
    return container;
}
