import { apiFetch } from '$lib/api/client'
import type { BillType, Currency } from '$lib/types'

export type ThemeMode = '' | 'dark' | 'light' | 'system'
export type DateFormat = '' | 'dmy' | 'mdy'
export type ExportFormat = 'csv' | 'pdf'
export type ReminderTone = 'friendly' | 'formal'

export interface UserSettings {
  theme: ThemeMode
  date_format: DateFormat
  default_currency: Currency
  favorite_currencies: Currency[]
  default_bill_type: BillType
  default_tax_percent: number
  default_service_percent: number
  favorite_categories: string[]
  export_format: ExportFormat
  reminder_include_amount: boolean
  reminder_tone: ReminderTone
}

/** Preferensi akun. User free menerima default untuk field premium. */
export function getSettingsApi(): Promise<UserSettings> {
  return apiFetch<UserSettings>('/api/me/settings', { auth: true })
}

/** Simpan preferensi. Field premium hanya diterima untuk user PREMIUM. */
export function updateSettingsApi(patch: Partial<UserSettings>): Promise<UserSettings> {
  return apiFetch<UserSettings>('/api/me/settings', {
    method: 'PUT',
    auth: true,
    body: patch
  })
}
