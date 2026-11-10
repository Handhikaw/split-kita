import { apiFetch } from '$lib/api/client'
import { parseBackendAmount, toBackendMajor } from '$lib/money'
import { GRADIENTS } from '$lib/stores.svelte'
import type { Participant } from '$lib/types'

// ── DTO backend ──

interface GoalParticipantDto {
  participant_id: number
  name: string
  is_owner: boolean
  total_contributed: string
  contribution_count: number
}

interface GoalContributionDto {
  id: number
  participant_id: number
  name: string
  amount: string
  note: string | null
  paid_at: string
}

export interface GoalBillDto {
  id: number
  status: string
  name: string
  currency: string
  target_amount: string
  total_collected: string
  remaining: string
  description: string | null
  expired_at: string | null
  plan: string
  read_only: boolean
  viewer_is_premium: boolean
  limits: { max_participants: number; max_expenses: number }
  usage: { participant_count: number; expense_count: number }
  participants: GoalParticipantDto[] | null
  contributions: GoalContributionDto[] | null
}

// ── Endpoint ──

export interface CreateGoalBillInput {
  title: string
  currency: string
  /** Minor-int. Diserialkan ke major string sesuai kontrak backend. */
  targetAmount: number
  description?: string
  creatorName?: string
}

export interface CreateGoalBillResult {
  public_id: string
  title: string
  status: string
  target_amount: string
  expired_at: string | null
  owner_participant_id: number
}

export function createGoalBill(input: CreateGoalBillInput) {
  return apiFetch<CreateGoalBillResult>('/api/goal-bills', {
    method: 'POST',
    body: {
      title: input.title,
      currency: input.currency,
      target_amount: toBackendMajor(input.targetAmount, input.currency),
      ...(input.description ? { description: input.description } : {}),
      ...(input.creatorName ? { creator_name: input.creatorName } : {})
    },
    auth: true
  })
}

/** GET patungan publik; token dikirim (bila ada) untuk viewer_is_premium. */
export function getGoalBill(publicId: string) {
  return apiFetch<GoalBillDto>(`/api/goal-bills/${encodeURIComponent(publicId)}`, { auth: true })
}

export interface AddContributionInput {
  participantId: number
  /** Minor-int. */
  amount: number
  currency: string
  note?: string
}

export function addContributionApi(
  publicId: string,
  input: AddContributionInput,
  claimedId?: number
) {
  return apiFetch<unknown>(`/api/goal-bills/${encodeURIComponent(publicId)}/contributions`, {
    method: 'POST',
    body: {
      participant_id: input.participantId,
      amount: toBackendMajor(input.amount, input.currency),
      ...(input.note ? { note: input.note } : {})
    },
    auth: true,
    participantId: claimedId
  })
}

export function deleteContributionApi(publicId: string, contributionId: number, claimedId?: number) {
  return apiFetch<unknown>(
    `/api/goal-bills/${encodeURIComponent(publicId)}/contributions/${contributionId}`,
    { method: 'DELETE', auth: true, participantId: claimedId }
  )
}

export interface UpdateGoalBillInput {
  title?: string
  /** Minor-int. */
  targetAmount?: number
  description?: string
}

/** Owner-only. Field yang undefined tidak dikirim (tidak berubah). */
export function updateGoalBillApi(
  publicId: string,
  input: UpdateGoalBillInput,
  currency: string,
  claimedId?: number
) {
  return apiFetch<GoalBillDto>(`/api/goal-bills/${encodeURIComponent(publicId)}`, {
    method: 'PATCH',
    body: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.targetAmount !== undefined
        ? { target_amount: toBackendMajor(input.targetAmount, currency) }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {})
    },
    auth: true,
    participantId: claimedId
  })
}

// ── View (domain frontend) ──

export interface GoalParticipant extends Participant {
  isOwner: boolean
  totalContributed: number
  contributionCount: number
}

export interface GoalContribution {
  id: number
  participantId: number
  name: string
  amount: number
  note: string | null
  paidAt: string
}

export interface GoalBillView {
  id: number
  status: string
  name: string
  currency: string
  targetAmount: number
  totalCollected: number
  remaining: number
  description: string | null
  expiredAt: string | null
  plan: string
  readOnly: boolean
  viewerIsPremium: boolean
  limits: { maxParticipants: number; maxExpenses: number }
  usage: { participantCount: number; expenseCount: number }
  participants: GoalParticipant[]
  contributions: GoalContribution[]
}

function gradFor(index: number): string {
  return GRADIENTS[index % GRADIENTS.length]
}

export function mapGoalBill(dto: GoalBillDto): GoalBillView {
  const cur = dto.currency
  const sortedParts = [...(dto.participants ?? [])].sort(
    (a, b) => a.participant_id - b.participant_id
  )
  const participants: GoalParticipant[] = sortedParts.map((p) => ({
    id: p.participant_id,
    name: p.name,
    grad: gradFor(p.participant_id),
    isOwner: p.is_owner,
    totalContributed: parseBackendAmount(p.total_contributed, cur),
    contributionCount: p.contribution_count
  }))

  const contributions: GoalContribution[] = [...(dto.contributions ?? [])].map((c) => ({
    id: c.id,
    participantId: c.participant_id,
    name: c.name,
    amount: parseBackendAmount(c.amount, cur),
    note: c.note,
    paidAt: c.paid_at
  }))

  return {
    id: dto.id,
    status: dto.status,
    name: dto.name,
    currency: cur,
    targetAmount: parseBackendAmount(dto.target_amount, cur),
    totalCollected: parseBackendAmount(dto.total_collected, cur),
    remaining: parseBackendAmount(dto.remaining, cur),
    description: dto.description,
    expiredAt: dto.expired_at,
    plan: dto.plan ?? 'free',
    readOnly: dto.read_only ?? false,
    viewerIsPremium: dto.viewer_is_premium ?? false,
    limits: {
      maxParticipants: dto.limits?.max_participants ?? 0,
      maxExpenses: dto.limits?.max_expenses ?? 0
    },
    usage: {
      participantCount: dto.usage?.participant_count ?? participants.length,
      expenseCount: dto.usage?.expense_count ?? 0
    },
    participants,
    contributions
  }
}
