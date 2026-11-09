import { API_BASE_URL } from '$lib/api/config'

/**
 * Identitas anonymous per-device + klaim peserta per-bill.
 *
 * Model sharing app ini (tanpa akun):
 * - Tiap device punya UUID anonymous (`sk-anon-id`), didaftarkan sekali via
 *   POST /api/auth/anonymous -> { access_token, user_id }.
 * - Tiap bill yang dibuka bisa "diklaim" sebagai salah satu peserta
 *   (`sk-claim-<public_id>` = participant_id). Id ini dikirim sebagai
 *   header X-Participant-ID di endpoint mutasi.
 *
 * File .ts biasa (bukan .svelte.ts) karena tidak butuh reactivity —
 * cukup localStorage + fungsi murni.
 */

const ANON_KEY = 'sk-anon-id'
const TOKEN_KEY = 'sk-access-token'
const UID_KEY = 'sk-user-id'
const PROFILE_KEY = 'sk-user-profile'

export interface UserProfile {
  user_id: number
  name: string
  email: string
  image: string
  role: string
  provider: string
  is_premium: boolean
}

const claimKey = (publicId: string) => `sk-claim-${publicId}`

function storage(): Storage | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
  try {
    return localStorage
  } catch {
    return null
  }
}

export function getAnonymousId(): string {
  const store = storage()
  if (!store) return ''
  let id = store.getItem(ANON_KEY)
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `anon-${Date.now()}`
    store.setItem(ANON_KEY, id)
  }
  return id
}

export function getAccessToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null
}

export function getUserId(): number | null {
  const raw = storage()?.getItem(UID_KEY)
  const n = raw == null ? NaN : parseInt(raw, 10)
  return Number.isFinite(n) ? n : null
}

export function clearAuth(): void {
  storage()?.removeItem(TOKEN_KEY)
  storage()?.removeItem(UID_KEY)
  storage()?.removeItem(PROFILE_KEY)
}

export function getProfile(): UserProfile | null {
  const raw = storage()?.getItem(PROFILE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as UserProfile
  } catch {
    return null
  }
}

export function setProfile(profile: UserProfile): void {
  storage()?.setItem(PROFILE_KEY, JSON.stringify(profile))
}

/** Logout penuh: token, profil, dan identitas anonymous device. */
export function logout(): void {
  clearAuth()
  storage()?.removeItem(ANON_KEY)
}

interface AuthApiPayload {
  access_token?: string
  user_id?: number
  name?: string
  email?: string
  image?: string
  role?: string
  provider?: string
  is_premium?: boolean
  message?: string
}

function profileFrom(data: AuthApiPayload): UserProfile {
  return {
    user_id: data.user_id ?? 0,
    name: data.name ?? '',
    email: data.email ?? '',
    image: data.image ?? '',
    role: data.role ?? 'USER',
    provider: data.provider ?? 'anonymous',
    is_premium: Boolean(data.is_premium)
  }
}

/** Tukar Google ID token dengan JWT aplikasi; simpan profil. */
export async function loginWithGoogle(idToken: string): Promise<UserProfile> {
  let token = getAccessToken()
  if (!token) token = await ensureAuth()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['X-API-Key'] = token

  const res = await fetch(`${API_BASE_URL}/api/auth/google`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ id_token: idToken })
  })
  const json = (await res.json().catch(() => null)) as
    | ({ data?: AuthApiPayload } & AuthApiPayload)
    | null
  const data = json?.data ?? json
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.message || `Login Google gagal (${res.status})`)
  }

  storage()?.setItem(TOKEN_KEY, data.access_token)
  if (data.user_id != null) storage()?.setItem(UID_KEY, String(data.user_id))
  const profile = profileFrom(data)
  setProfile(profile)
  return profile
}

/** Ambil profil dari server (kalau ada token). Null kalau offline/unauthorized. */
export async function fetchMe(): Promise<UserProfile | null> {
  const token = getAccessToken()
  if (!token) return null
  try {
    const res = await fetch(`${API_BASE_URL}/api/me`, {
      headers: { 'X-API-Key': token }
    })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: AuthApiPayload } & AuthApiPayload
    const data = json.data ?? json
    if (!data.user_id) return null
    const profile = profileFrom(data)
    setProfile(profile)
    return profile
  } catch {
    return null
  }
}

interface AnonData {
  access_token: string
  user_id: number
  role: string
}

/**
 * Pastikan ada access token. Return token, atau null kalau backend
 * tidak bisa dihubungi (offline / CORS / 5xx). Tidak pernah throw —
 * pemanggil yang memutuskan (GET public boleh tanpa token).
 */
export async function ensureAuth(retry = false): Promise<string | null> {
  const store = storage()
  if (!store) return null

  if (!retry) {
    const existing = store.getItem(TOKEN_KEY)
    if (existing) return existing
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/anonymous`, {
      method: 'POST',
      headers: { 'X-Anonymous-Id': getAnonymousId() }
    })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: AnonData } & Partial<AnonData>
    const data: Partial<AnonData> = json.data ?? json
    if (!data.access_token) return null
    store.setItem(TOKEN_KEY, data.access_token)
    if (data.user_id != null) store.setItem(UID_KEY, String(data.user_id))
    return data.access_token
  } catch {
    return null
  }
}

// ── Klaim peserta per-bill ──────────────────────────────────

export function getClaimedParticipant(publicId: string): number | null {
  const raw = storage()?.getItem(claimKey(publicId))
  const n = raw == null ? NaN : parseInt(raw, 10)
  return Number.isFinite(n) ? n : null
}

export function setClaimedParticipant(publicId: string, participantId: number): void {
  storage()?.setItem(claimKey(publicId), String(participantId))
}

export function clearClaim(publicId: string): void {
  storage()?.removeItem(claimKey(publicId))
}
