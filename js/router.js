// Hash tabanlı yönlendirici: rota eşleme, yetki kontrolü, kaydedilmemiş form uyarısı, sayfa yükleme.
import { routes, notFoundRoute } from './routes.js';
import { state, isSignedIn, isOwner, canAny, isDirty, clearAllDirty } from './state.js';
import { confirmDialog } from './ui/dialog.js';
import { toast } from './ui/toast.js';
import { showLoading } from './ui/skeleton.js';
import { errorView } from './ui/error.js';
import { setupRedirect } from './kurulum-yonlendirme.js';   // W1.5: owner'ın kurulumu bitmediyse dashboard yerine #/kurulum

const DEFAULT_HASH = '#/dashboard';
const PASSWORD_PATH = '#/sifre-belirle';
const mustChangePassword = () => Boolean(state.session?.user?.must_change_password);
let container;
let afterRender = () => {};
let committed = '';     // en son açılmış (onaylanmış) hash
let reverting = false;  // kaydedilmemiş form uyarısı için hash'i geri alırken true
let generation = 0;
let cleanup = null;
let current = null;

/** '#/uyeler/42?x=1' -> { route, params, query } veya null */
export function match(hash) {
    const [pathPart, queryPart = ''] = hash.split('?');
    const segments = pathPart.split('/').filter(Boolean);
    for (const route of routes) {
        const pattern = route.path.split('/').filter(Boolean);
        if (pattern.length !== segments.length) continue;
        const params = {};
        const ok = pattern.every((part, index) => {
            if (part.startsWith(':')) { params[part.slice(1)] = decodeURIComponent(segments[index]); return true; }
            return part === segments[index];
        });
        if (ok) return { route, params, query: Object.fromEntries(new URLSearchParams(queryPart)) };
    }
    return null;
}

/** Bu rotaya mevcut oturum ve şubeyle girilebilir mi? */
export function isAllowed(route) {
    if (route.mockOnly && !state.mock) return false;
    if (route.public) return true;
    if (!isSignedIn()) return false;
    if (mustChangePassword()) return route.path === PASSWORD_PATH;   // W1.2: şifre belirlenene kadar başka rota açılmaz
    if (route.ownerOnly) return isOwner();
    return canAny(route.permissions);
}

export const currentRoute = () => current;

export function initRouter({ container: target, onRendered }) {
    container = target;
    afterRender = onRendered ?? afterRender;
    window.addEventListener('hashchange', onHashChange);
    return render();
}

/** Aynı rotayı yeniden çizer (şube değişince, oturum değişince). Kaydedilmemiş form varsa sorar. */
export async function refresh() {
    if (!(await confirmLeave())) return false;
    await render();
    return true;
}

/** Kaydedilmemiş form varsa sorar. true = devam edilebilir (kayıt temizlenir). Şube/kullanıcı değişimi gibi işlemler de bunu kullanır. */
export async function confirmLeave() {
    if (isDirty() && !(await askLeave())) return false;
    clearAllDirty();
    return true;
}

export const rerender = () => render();

export function go(hash) {
    if (location.hash === hash) return render();
    location.hash = hash;
    return undefined;
}

function askLeave() {
    return confirmDialog({
        title: 'Kaydedilmemiş değişiklikler var',
        message: 'Bu sayfadan ayrılırsanız girdiğiniz bilgiler kaybolacak. Ayrılmak istiyor musunuz?',
        confirmLabel: 'Ayrıl',
        cancelLabel: 'Sayfada kal',
        danger: true,
    });
}

async function onHashChange() {
    if (reverting) { reverting = false; return; }
    const target = location.hash;
    if (isDirty() && committed && target !== committed) {
        reverting = true;
        location.hash = committed;           // kullanıcıyı yerinde tut, sonra sor
        if (await askLeave()) {
            clearAllDirty();
            location.hash = target;
        }
        return;
    }
    await render();
}

async function render() {
    if (!location.hash) history.replaceState(null, '', location.pathname + location.search + DEFAULT_HASH);
    const hash = location.hash;
    const found = match(hash) ?? { route: notFoundRoute, params: {}, query: {} };
    const { route } = found;
    const mine = ++generation;

    if (!route.public && !isSignedIn()) {
        location.replace(state.loginPath);
        return;
    }
    if (mustChangePassword() && route.path !== PASSWORD_PATH) {
        location.replace(PASSWORD_PATH);
        return;
    }
    if (!isAllowed(route)) {
        if (isSignedIn() && route !== notFoundRoute && !route.mockOnly) {
            toast.warn('Bu sayfaya erişiminiz yok');
            location.replace(DEFAULT_HASH);   // hashchange yeniden render'ı tetikler
            return;
        }
        found.route = notFoundRoute;
    }

    const setupTarget = await setupRedirect(found.route);   // W1.5: yalnızca owner + #/dashboard için; diğerlerinde anında null
    if (mine !== generation) return;
    if (setupTarget) {
        location.replace(setupTarget);
        return;
    }

    const active = found.route;
    committed = location.hash;
    current = { ...active, params: found.params, query: found.query };
    if (cleanup) { try { cleanup(); } catch { /* sayfa temizliği hatası yok sayılır */ } cleanup = null; }
    container.replaceChildren();
    afterRender({ route: current, phase: 'start' });
    const stop = showLoading(container);
    try {
        const page = await active.load();
        if (mine !== generation) return;          // daha yeni bir gezinme başladı
        stop();
        container.replaceChildren();
        const result = await page.default({ container, params: found.params, query: found.query, route: current });
        if (mine !== generation) { if (typeof result === 'function') result(); return; }
        if (typeof result === 'function') cleanup = result;
    } catch (error) {
        if (mine !== generation) return;
        stop();
        container.replaceChildren(errorView(error, { onRetry: () => render() }));
    }
    afterRender({ route: current, phase: 'done' });
}
