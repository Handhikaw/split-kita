import type { Currency } from '$lib/types'

export interface CurrencyOption {
  code: Currency
  flag: string
  label: string
}

/** Currency yang didukung frontend (sinkron dengan backend money.currencyScale). */
export const CURRENCIES: CurrencyOption[] = [
  { code: 'IDR', flag: '🇮🇩', label: 'Rupiah' },
  { code: 'USD', flag: '🇺🇸', label: 'Dollar' },
  { code: 'SGD', flag: '🇸🇬', label: 'S. Dollar' },
  { code: 'MYR', flag: '🇲🇾', label: 'Ringgit' },
  { code: 'EUR', flag: '🇪🇺', label: 'Euro' },
  { code: 'GBP', flag: '🇬🇧', label: 'Pound' },
  { code: 'JPY', flag: '🇯🇵', label: 'Yen' },
  { code: 'THB', flag: '🇹🇭', label: 'Baht' },
  { code: 'AUD', flag: '🇦🇺', label: 'Aus Dollar' },
  { code: 'CAD', flag: '🇨🇦', label: 'Can Dollar' },
  { code: 'CNY', flag: '🇨🇳', label: 'Yuan' },
  { code: 'KRW', flag: '🇰🇷', label: 'Won' }
]

export const CURRENCY_CODES = CURRENCIES.map((c) => c.code)

export function isCurrency(value: string | null | undefined): value is Currency {
  return !!value && CURRENCIES.some((c) => c.code === value)
}

export function currencyOption(code: string | null | undefined): CurrencyOption {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
}

export const LAST_CURRENCY_KEY = 'sk-last-currency'

/** Currency terakhir yang dipakai (fallback untuk user free). */
export function lastUsedCurrency(): Currency {
  if (typeof localStorage === 'undefined') return 'IDR'
  try {
    const stored = localStorage.getItem(LAST_CURRENCY_KEY)
    return isCurrency(stored) ? stored : 'IDR'
  } catch {
    return 'IDR'
  }
}

export function rememberCurrency(code: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(LAST_CURRENCY_KEY, code)
  } catch {
    // storage penuh / private mode — abaikan.
  }
}
