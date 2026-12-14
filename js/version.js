// Yeni sürüm uyarısı. version.json (workflow'un yazdığı commit kimliği) periyodik ve sekme odağa gelince okunur.
// Değişmişse "Panelin yeni sürümü hazır. Yenile" bildirimi gösterilir. Yerelde sürüm hep "dev"dir.
import { toast } from './ui/toast.js';
import { isDirty } from './state.js';
import { confirmDialog } from './ui/dialog.js';

const INTERVAL_MS = 5 * 60 * 1000;
let baseline = null;
let announced = false;

async function fetchVersion() {
    try {
        const response = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store', redirect: 'error' });
        if (!response.ok) return null;
        const { version } = await response.json();
        return typeof version === 'string' ? version : null;
    } catch {
        return null;   // ağ yok veya dosya yok: sessizce geç
    }
}

export async function checkVersion() {
    const version = await fetchVersion();
    if (!version) return;
    if (baseline === null) { baseline = version; return; }
    if (version !== baseline) showNewVersion();
}

export function showNewVersion() {
    if (announced) return;
    announced = true;
    toast.show({
        message: 'Panelin yeni sürümü hazır.',
        tone: 'info',
        duration: 0,
        action: {
            label: 'Yenile',
            onClick: async () => {
                if (isDirty() && !(await confirmDialog({
                    title: 'Kaydedilmemiş değişiklikler var',
                    message: 'Yenilerseniz girdiğiniz bilgiler kaybolacak. Yine de yenilensin mi?',
                    confirmLabel: 'Yenile', cancelLabel: 'Vazgeç', danger: true,
                }))) { announced = false; return; }
                location.reload();
            },
        },
    });
}

export function startVersionWatch() {
    void checkVersion();
    setInterval(checkVersion, INTERVAL_MS);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkVersion();
    });
}
