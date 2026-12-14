// Genel arama (üst bar, W1.6). `/` kısayolu, en az 2 karakter, 300 ms gecikmeli istek, klavyeyle gezinme (ok tuşları, Enter, Esc).
// API: gym_search (API-Sozlesmesi.md 6.4.3). Sonuçlar seçili şube ve kişinin yetkisiyle sunucuda sınırlanır.
// Aranan metin değiştikçe eski istek yok sayılır (api istemcisi iptali desteklemez; yanıt gelse de ekrana yansımaz).
//   initGlobalSearch()   js/layout.js initLayout içinde bir kez çağırır (#app-search girdisini bağlar)
import { api } from '../api/client.js';
import { state, subscribe, isSignedIn } from '../state.js';
import { go } from '../router.js';
import { h, uid } from './dom.js';
import { badge, statusBadge } from './badge.js';
import { showLoading } from './skeleton.js';
import { emptyView } from './empty.js';
import { errorView } from './error.js';
import { isLocked } from './lock-screen.js';

const MIN_LENGTH = 2;
const DEBOUNCE_MS = 300;

let input; let panel; let wrap;
let debounce = 0;
let requestId = 0;
let options = [];     // { el, route }
let active = -1;
let lastTerm = '';

export function initGlobalSearch() {
    input = document.getElementById('app-search');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    input.disabled = false;
    input.placeholder = 'Üye veya personel ara (/)';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-keyshortcuts', '/');
    const panelId = uid('search');
    input.setAttribute('aria-controls', panelId);
    wrap = input.parentElement;
    wrap.classList.add('search-wrap');
    panel = h('div', { class: 'search-panel', id: panelId, hidden: true });
    wrap.append(panel);

    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onKeydown);
    input.addEventListener('focus', () => { if (input.value.trim().length >= MIN_LENGTH && panel.childElementCount) openPanel(); });
    wrap.addEventListener('focusout', event => {
        if (!event.relatedTarget || !wrap.contains(event.relatedTarget)) closePanel();
    });
    // Panele tıklamak girdinin odağını almasın (sonuç seçimi ve "Tekrar dene" yine çalışır).
    panel.addEventListener('mousedown', event => event.preventDefault());
    document.addEventListener('keydown', onShortcut);
    subscribe(reason => { if (reason === 'session' || reason === 'branch') reset(); });
}

/* ---------- Kısayol ---------- */

function typingTarget(target) {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function onShortcut(event) {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (typingTarget(event.target) || typingTarget(document.activeElement)) return;
    if (!isSignedIn() || isLocked() || document.querySelector('dialog[open]')) return;
    if (!input.offsetParent) return;          // üst bar gizli (giriş sayfası vb.)
    event.preventDefault();
    input.focus();
    input.select();
}

/* ---------- Girdi ve klavye ---------- */

function onInput() {
    clearTimeout(debounce);
    const term = input.value.trim();
    requestId += 1;                            // uçuştaki eski istek yok sayılır
    if (term.length === 0) { closePanel(); return; }
    if (term.length < MIN_LENGTH) {
        render(h('p', { class: 'search-note', role: 'status', text: 'En az 2 karakter yazın.' }));
        return;
    }
    render(searching());
    debounce = setTimeout(() => { void run(term); }, DEBOUNCE_MS);
}

function onKeydown(event) {
    switch (event.key) {
        case 'ArrowDown':
        case 'ArrowUp': {
            if (!options.length) return;
            event.preventDefault();
            if (panel.hidden) openPanel();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setActive(active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length);
            break;
        }
        case 'Enter': {
            const term = input.value.trim();
            if (options.length) {
                event.preventDefault();
                choose(options[active >= 0 ? active : 0]);
            } else if (term.length >= MIN_LENGTH && !panel.hidden) {
                event.preventDefault();
                clearTimeout(debounce);
                if (term !== lastTerm) void run(term);
            }
            break;
        }
        case 'Escape':
            if (!panel.hidden) { event.preventDefault(); closePanel(); }
            else if (input.value) { event.preventDefault(); input.value = ''; requestId += 1; }
            else input.blur();
            break;
        case 'Tab':
            closePanel();
            break;
        default:
    }
}

/* ---------- İstek ve görünüm ---------- */

const searching = () => h('div', { role: 'status' }, h('span', { class: 'visually-hidden', text: 'Aranıyor' }), showLoadingBox());
function showLoadingBox() {
    const box = h('div');
    showLoading(box, { lines: 2, slowAfterMs: 10000 });
    return box;
}

async function run(term) {
    const mine = ++requestId;
    lastTerm = term;
    render(searching());
    try {
        const data = await api.rpc('gym_search', { branch_id: state.allBranches ? null : state.branchId, term });
        if (mine !== requestId) return;       // aranan metin değişti: eski yanıt yok sayılır
        const members = data?.members ?? [];
        const staff = data?.staff ?? [];
        if (!members.length && !staff.length) {
            render(emptyView({ icon: '🔍', title: 'Sonuç bulunamadı', message: `"${term}" için eşleşen kayıt yok. Başka bir ad deneyin.` }));
            return;
        }
        render(results(members, staff));
    } catch (error) {
        if (mine !== requestId) return;
        lastTerm = '';
        render(errorView(error, { onRetry: () => { void run(term); } }));
    }
}

const MEMBER_STATUS = { active: ['Aktif', 'ok'], expired: ['Süresi doldu', 'warn'] };

function results(members, staff) {
    const optionList = [];
    const listId = `${panel.id}-list`;
    const group = (title, rows) => rows.length ? [
        h('li', { class: 'search-group', role: 'presentation', text: title }),
        ...rows,
    ] : [];
    const memberRows = members.map(member => option(`${listId}-m${member.id}`, `#/uyeler/${encodeURIComponent(member.id)}`, [
        h('span', { class: 'search-name', text: member.name }),
        h('span', { class: 'search-meta' },
            badge(...(MEMBER_STATUS[member.status] ?? [member.status, 'neutral'])),
            member.branch_name && h('span', { text: member.branch_name }),
            member.trainer_name && h('span', { text: `Antrenör: ${member.trainer_name}` })),
    ], optionList));
    const staffRows = staff.map(person => option(`${listId}-s${person.id}`, `#/personel/${encodeURIComponent(person.id)}`, [
        h('span', { class: 'search-name', text: person.name }),
        h('span', { class: 'search-meta' }, statusBadge(person.status), person.email && h('span', { text: person.email })),
    ], optionList));
    const ul = h('ul', { class: 'search-list', id: listId, role: 'listbox', 'aria-label': 'Arama sonuçları' },
        group('Üyeler', memberRows), group('Personel', staffRows));
    ul.__options = optionList;
    return ul;
}

function option(id, route, children, collector) {
    const el = h('li', { class: 'search-option', id, role: 'option', 'aria-selected': 'false' }, children);
    const item = { el, route };
    el.addEventListener('click', () => choose(item));
    el.addEventListener('mousemove', () => { if (options[active] !== item) setActive(options.indexOf(item)); });
    collector.push(item);
    return el;
}

function render(content) {
    options = content.__options ?? [];
    active = -1;
    input.removeAttribute('aria-activedescendant');
    panel.replaceChildren(content);
    openPanel();
}

function setActive(index) {
    options[active]?.el.setAttribute('aria-selected', 'false');
    active = index;
    const item = options[index];
    if (!item) { input.removeAttribute('aria-activedescendant'); return; }
    item.el.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', item.el.id);
    item.el.scrollIntoView({ block: 'nearest' });
}

function openPanel() {
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
}

function closePanel() {
    if (!panel) return;
    clearTimeout(debounce);
    panel.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
}

function choose(item) {
    if (!item) return;
    requestId += 1;
    closePanel();
    input.value = '';
    options = []; active = -1; lastTerm = '';
    panel.replaceChildren();
    input.blur();
    go(item.route);
}

/** Oturum veya şube değişince önceki şubenin sonuçları kalmasın. */
function reset() {
    requestId += 1;
    clearTimeout(debounce);
    input.value = '';
    options = []; active = -1; lastTerm = '';
    panel.replaceChildren();
    closePanel();
}
