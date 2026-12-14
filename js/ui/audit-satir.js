// İşlem geçmişi satırı ve tarih yardımcıları (Dashboard "son işlemler" kartı, İşlem geçmişi sayfası, bildirim zili).
//   auditSentence(kayit)  ->  "12 Ara 14:05 · Ahmet Y. · Üyelik iptal edildi"
// Etiketler API-Sozlesmesi.md bölüm 4'ten alınır; sunucu `label` gönderirse o kullanılır.
import { h } from './dom.js';

const TIME_ZONE = 'Europe/Istanbul';
const dayMonth = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, day: 'numeric', month: 'short' });
const hourMinute = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const year = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, year: 'numeric' });

/** "12 Ara 14:05" (başka yıldan ise "12 Ara 2025 14:05"). Geçersiz değerde boş metin. */
export function formatWhen(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const sameYear = year.format(date) === year.format(new Date());
    const day = dayMonth.format(date).replace('.', '');
    return `${day}${sameYear ? '' : ` ${year.format(date)}`} ${hourMinute.format(date)}`;
}

/** "Ahmet Yılmaz" -> "Ahmet Y.", tek sözcük aynen kalır. İşlemi yapan yoksa sistem işlemidir. */
export function shortName(person) {
    const name = String(person?.name ?? '').trim();
    if (!name) return 'Sistem';
    const parts = name.split(/\s+/);
    if (parts.length < 2) return name;
    return `${parts.slice(0, -1).join(' ')} ${parts.at(-1).charAt(0).toLocaleUpperCase('tr')}.`;
}

/** audit_log.action -> Türkçe etiket (API-Sozlesmesi.md bölüm 4). */
export const ACTION_LABELS = {
    'staff.created': 'Personel eklendi',
    'staff.assignment_added': 'Göreve eklendi',
    'staff.assignment_ended': 'Görevden alındı',
    'staff.permissions_changed': 'Yetkiler değiştirildi',
    'staff.password_reset': 'Geçici şifre atandı',
    'staff.password_changed': 'Şifre değiştirildi',
    'staff.disabled': 'Hesap devre dışı bırakıldı',
    'staff.owner_granted': 'İşletme yöneticisi yapıldı',
    'branch.created': 'Şube açıldı',
    'branch.updated': 'Şube bilgisi güncellendi',
    'branch.deactivated': 'Şube pasife alındı',
    'branch.activated': 'Şube yeniden aktif edildi',
    'settings.changed': 'İşletme ayarı değiştirildi',
    'member.registered': 'Üye kaydedildi',
    'member.renewed': 'Üyelik yenilendi',
    'member.dates_changed': 'Üyelik tarihi değiştirildi',
    'member.branch_access_changed': 'Şube erişimi değiştirildi',
    'member.cancelled': 'Üyelik iptal edildi',
    'member.frozen': 'Üyelik donduruldu',
    'member.temp_access_granted': 'Geçici şube erişimi verildi',
    'member.trainer_assigned': 'Antrenör atandı',
    'member.activation_code_created': 'Aktivasyon kodu üretildi',
    'member.merged': 'Üye kayıtları birleştirildi',
    'member.anonymized': 'Üye anonimleştirildi',
    'transfer.prepared': 'Transfer hazırlandı',
    'transfer.approved': 'Transfer onaylandı',
    'transfer.rejected': 'Transfer reddedildi',
    'payment.recorded': 'Tahsilat girildi',
    'payment.corrected': 'Tahsilat düzeltildi',
    'payment.refunded': 'İade kaydedildi',
    'price.changed': 'Fiyat değiştirildi',
    'campaign.published': 'Kampanya yayınlandı',
    'campaign.removed': 'Kampanya kaldırıldı',
    'announcement.published': 'Duyuru yayınlandı',
    'announcement.removed': 'Duyuru kaldırıldı',
    'hours.changed': 'Çalışma saati değiştirildi',
    'inventory.published': 'Envanter yayınlandı',
    'class.cancelled': 'Ders iptal edildi',
    'class.rescheduled': 'Ders saati değiştirildi',
    'class.handed_over': 'Ders devredildi',
    'export.performed': 'Liste dışa aktarıldı',
    'kvkk.request_received': 'KVKK talebi alındı',
    'kvkk.request_resolved': 'KVKK talebi sonuçlandırıldı',
    'program.published': 'Program yayınlandı',
    'nutrition_target.set': 'Beslenme hedefi girildi',
};

/** İşlem türü süzgeci için gruplar: önek (gym_audit_log `action` "staff." biçimini kabul eder) + o gruptaki işlemler. */
export const ACTION_GROUPS = [
    { prefix: 'staff.', label: 'Personel ve yetki' },
    { prefix: 'member.', label: 'Üyelik' },
    { prefix: 'transfer.', label: 'Transfer' },
    { prefix: 'payment.', label: 'Tahsilat' },
    { prefix: 'branch.', label: 'Şube' },
    { prefix: 'settings.', label: 'Ayarlar' },
    { prefix: 'class.', label: 'Grup dersi' },
    { prefix: 'campaign.', label: 'Kampanya' },
    { prefix: 'announcement.', label: 'Duyuru' },
    { prefix: 'price.', label: 'Fiyat' },
    { prefix: 'hours.', label: 'Çalışma saati' },
    { prefix: 'inventory.', label: 'Envanter' },
    { prefix: 'export.', label: 'Dışa aktarma' },
    { prefix: 'kvkk.', label: 'Kişisel veri' },
    { prefix: 'program.', label: 'Program' },
    { prefix: 'nutrition_target.', label: 'Beslenme hedefi' },
].map(group => ({ ...group, actions: Object.keys(ACTION_LABELS).filter(key => key.startsWith(group.prefix)) }));

export const actionLabel = entry => entry?.label || ACTION_LABELS[entry?.action] || 'İşlem yapıldı';

/** Tek satır sade cümle: "12 Ara 14:05 · Ahmet Y. · Üyelik iptal edildi". */
export function auditSentence(entry) {
    return `${formatWhen(entry.at)} · ${shortName(entry.actor)} · ${actionLabel(entry)}`;
}

/**
 * Liste satırı: ilk satır cümle, ikinci satır hedef (ve istenirse şube), üçüncü satır varsa ek bilgi.
 * @param {{ withBranch?: boolean, detail?: string|null }} options
 */
export function auditRow(entry, { withBranch = false, detail = null } = {}) {
    const target = [entry.target_label, withBranch ? entry.branch_name : null].filter(Boolean).join(' · ');
    return h('li', { class: 'audit-row' },
        h('div', { class: 'audit-line' },
            h('time', { datetime: entry.at, text: formatWhen(entry.at) }), ' · ',
            h('span', { class: 'audit-actor', text: shortName(entry.actor) }), ' · ',
            h('strong', { text: actionLabel(entry) })),
        target && h('div', { class: 'audit-target', text: target }),
        detail && h('div', { class: 'audit-detail', text: detail }));
}
