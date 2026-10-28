import { apiFetch } from '$lib/api/client'
import { parseBackendAmount, toBackendMajor } from '$lib/money'

export interface SettlementPaymentDto {
  id: number
  from: { id: number; name: string }
  to: { id: number; name: string }
  amount: string
  note: string | null
  paid_at: string
}

export interface SettlementPaymentView {
  id: number
  fromId: number
  from: string
  toId: number
  to: string
  amount: number
  note: string | null
  paidAt: string
}

export function mapSettlementPayment(
  dto: SettlementPaymentDto,
  currency: string
): SettlementPaymentView {
  return {
    id: dto.id,
    fromId: dto.from.id,
    from: dto.from.name,
    toId: dto.to.id,
    to: dto.to.name,
    amount: parseBackendAmount(dto.amount, currency),
    note: dto.note,
    paidAt: dto.paid_at
  }
}

export interface AddSettlementInput {
  fromParticipantId: number
  toParticipantId: number
  /** Minor-int. */
  amount: number
  currency: string
  note?: string
}

export function addSettlementPaymentApi(
  publicId: string,
  input: AddSettlementInput,
  claimedId?: number
) {
  return apiFetch<unknown>(`/api/settlement/${encodeURIComponent(publicId)}`, {
    method: 'POST',
    body: {
      from_participant_id: input.fromParticipantId,
      to_participant_id: input.toParticipantId,
      amount: toBackendMajor(input.amount, input.currency),
      ...(input.note ? { note: input.note } : {})
    },
    auth: true,
    participantId: claimedId
  })
}

export function deleteSettlementPaymentApi(
  publicId: string,
  settlementId: number,
  claimedId?: number
) {
  return apiFetch<unknown>(
    `/api/settlement/${encodeURIComponent(publicId)}/${settlementId}`,
    { method: 'DELETE', auth: true, participantId: claimedId }
  )
}
