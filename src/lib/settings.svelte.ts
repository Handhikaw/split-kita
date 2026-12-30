import {
  getSettingsApi,
  updateSettingsApi,
  type DateFormat,
  type ExportFormat,
  type ReminderTone,
  type ThemeMode,
  type UserSettings
} from '$lib/api/settings'
import { isCurrency } from '$lib/currencies'
import { toUserMessage } from '$lib/api/client'
import type { BillType, Currency } from '$lib/types'

const DEFAULT: UserSettings = {
  theme: '',
  date_format: '',
  default_currency: 'IDR',
  favorite_currencies: [],
  default_bill_type: 'split',
  default_tax_percent: 0,
  default_service_percent: 0,
  favorite_categories: [],
  export_format: 'pdf',
  reminder_include_amount: true,
  reminder_tone: 'friendly'
}

const THEMES: ThemeMode[] = ['', 'dark', 'light', 'system']
const DATE_FORMATS: DateFormat[] = ['', 'dmy', 'mdy']
const BILL_TYPES: BillType[] = ['split', 'group', 'goal']
const EXPORT_FORMATS: ExportFormat[] = ['csv', 'pdf']
const REMINDER_TONES: ReminderTone[] = ['friendly', 'formal']

let settings = $state<UserSettings | null>(null)
let loading = $state(false)
let error = $state('')
let inflight: Promise<UserSettings> | null = null

function clampPercent(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, n))
}

function sanitize(raw: Partial<UserSettings> | null | undefined): UserSettings {
  const favs = Array.isArray(raw?.favorite_currencies)
    ? raw.favorite_currencies.filter((c): c is Currency => isCurrency(c))
    : []
  const categories = Array.isArray(raw?.favorite_categories)
    ? raw.favorite_categories.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : []

  const theme = THEMES.includes((raw?.theme ?? '') as ThemeMode) ? (raw?.theme as ThemeMode) : ''
  const dateFormat = DATE_FORMATS.includes((raw?.date_format ?? '') as DateFormat)
    ? (raw?.date_format as DateFormat)
    : ''
  const billType = BILL_TYPES.includes((raw?.default_bill_type ?? '') as BillType)
    ? (raw?.default_bill_type as BillType)
    : 'split'
  const exportFormat = EXPORT_FORMATS.includes((raw?.export_format ?? '') as ExportFormat)
    ? (raw?.export_format as ExportFormat)
    : 'pdf'
  const reminderTone = REMINDER_TONES.includes((raw?.reminder_tone ?? '') as ReminderTone)
    ? (raw?.reminder_tone as ReminderTone)
    : 'friendly'

  return {
    theme,
    date_format: dateFormat,
    default_currency: isCurrency(raw?.default_currency ?? null)
      ? (raw?.default_currency as Currency)
      : DEFAULT.default_currency,
    favorite_currencies: [...new Set(favs)].slice(0, 4),
    default_bill_type: billType,
    default_tax_percent: clampPercent(raw?.default_tax_percent),
    default_service_percent: clampPercent(raw?.default_service_percent),
    favorite_categories: [...new Set(categories)].slice(0, 6),
    export_format: exportFormat,
    reminder_include_amount: raw?.reminder_include_amount !== false,
    reminder_tone: reminderTone
  }
}

/**
 * Muat preferensi sekali, atau paksa reload dengan `force`.
 * Panggilan yang berbarengan berbagi request yang sama supaya tidak ada
 * pemanggil yang keburu dapat DEFAULT.
 */
export function loadSettings(force = false): Promise<UserSettings> {
  if (settings && !force) return Promise.resolve(settings)
  if (inflight) return inflight

  loading = true
  error = ''
  inflight = (async () => {
    try {
      settings = sanitize(await getSettingsApi())
    } catch (e) {
      error = toUserMessage(e)
    } finally {
      loading = false
      inflight = null
    }
    return settings ?? DEFAULT
  })()

  return inflight
}

export function getCachedSettings(): UserSettings {
  return settings ?? DEFAULT
}

export function setCachedSettings(next: UserSettings): void {
  settings = sanitize(next)
}

export function resetSettings(): void {
  settings = null
  error = ''
}

/**
 * Simpan pilihan tema (boleh untuk semua user). Fire-and-forget:
 * tema tetap berlaku lokal walau request gagal.
 */
export async function persistTheme(mode: Exclude<ThemeMode, ''>): Promise<void> {
  settings = { ...(settings ?? DEFAULT), theme: mode }
  try {
    const res = await updateSettingsApi({ theme: mode })
    settings = sanitize(res)
  } catch {
    // offline / belum login — biarkan localStorage jadi fallback.
  }
}

/** Format tanggal boleh untuk semua user. */
export async function persistDateFormat(mode: DateFormat): Promise<void> {
  settings = { ...(settings ?? DEFAULT), date_format: mode }
  try {
    const res = await updateSettingsApi({ date_format: mode })
    settings = sanitize(res)
  } catch {
    // offline — abaikan; nilai tetap berlaku lokal sampai reload.
  }
}

export const settingsStore = {
  get value(): UserSettings {
    return settings ?? DEFAULT
  },
  get loading(): boolean {
    return loading
  },
  get error(): string {
    return error
  }
}
