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
  /** Saya pembuat bill -> boleh hapus permanen. */
  can_delete: boolean
  /** Saya peserta (bukan pembuat) -> hanya bisa unbind. */
  can_unbind: boolean
}

export interface DeleteBillResult {
  action: 'deleted' | 'unbound'
}

/** Daftar bill milik user (pembuat ATAU peserta). Butuh login (token). */
export function getMyBills(limit = 20) {
  return apiFetch<MyBillDto[]>(`/api/me/bills?limit=${limit}`, { auth: true })
}

/** Hapus permanen (owner) atau lepas dari akun (peserta non-owner). */
export function deleteBill(publicId: string) {
  return apiFetch<DeleteBillResult>(`/api/bills/${encodeURIComponent(publicId)}`, {
    method: 'DELETE',
    auth: true
  })
}
