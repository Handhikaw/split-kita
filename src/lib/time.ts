import { settingsStore } from '$lib/settings.svelte'

/**
 * Tanggal untuk tampilan (bukan input native). Mengikuti preferensi akun:
 * `dmy` -> 31/12/2026, `mdy` -> 12/31/2026, kosong -> "31 Des" (ringkas).
 */
export function formatDateDisplay(input: string | Date, mode?: string): string {
  const date = input instanceof Date ? input : parseDateOnly(input)
  if (!date) return String(input)

  const fmt = mode ?? settingsStore.value.date_format
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()

  if (fmt === 'dmy') return `${dd}/${mm}/${yyyy}`
  if (fmt === 'mdy') return `${mm}/${dd}/${yyyy}`
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

function parseDateOnly(input: string): Date | null {
  // "yyyy-mm-dd" -> tanggal lokal (hindari shift timezone).
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(input)
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  }
  const date = new Date(input)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Format waktu ala log aktivitas: "Hari ini · 14:32",
 * "Kemarin · 13:45", atau "11 Jul · 16:00".
 */
export function formatActivityTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso

  const time = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')

  const startOf = (x: Date) => {
    const c = new Date(x)
    c.setHours(0, 0, 0, 0)
    return c.getTime()
  }
  const dayDiff = Math.round((startOf(new Date()) - startOf(d)) / 86_400_000)

  if (dayDiff <= 0) return `Hari ini · ${time}`
  if (dayDiff === 1) return `Kemarin · ${time}`
  const date = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
  return `${date} · ${time}`
}
