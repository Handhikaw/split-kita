import { apiFetch } from '$lib/api/client'

// ── DTO backend ──

export interface MyBillDto {
  public_id: string
  kind: 'split' | 'group' | 'goal'
  title: string
  currency: string
  total_amount: string
  status: string
  /** Net saya (minor-int string). Null = saya bukan peserta. */
  my_net: string | null
  member_count: number
  /** Khusus goal; null/absent untuk split/group. */
  target_amount?: string
  collected_amount?: string
  plan: string
  read_only: boolean
  expired_at: string | null
  updated_at: string
}

/** Daftar bill milik user (pembuat ATAU peserta). Butuh login (token). */
export function getMyBills(limit = 20) {
  return apiFetch<MyBillDto[]>(`/api/me/bills?limit=${limit}`, { auth: true })
}
