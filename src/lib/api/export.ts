import { API_BASE_URL } from '$lib/api/config'
import { ensureAuth } from '$lib/identity'

export type ExportFormat = 'csv' | 'pdf'

/** Download export Premium (CSV/PDF) lewat blob agar header auth terkirim. */
export async function downloadBillExport(publicId: string, format: ExportFormat): Promise<void> {
  const token = await ensureAuth()
  const headers: Record<string, string> = {}
  if (token) headers['X-API-Key'] = token

  const res = await fetch(
    `${API_BASE_URL}/api/export/${encodeURIComponent(publicId)}?format=${format}`,
    { headers }
  )

  if (!res.ok) {
    let message = `Export gagal (${res.status})`
    try {
      const body = (await res.json()) as { message?: string }
      if (body?.message) message = body.message
    } catch {
      // body bukan JSON
    }
    throw new Error(message)
  }

  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename="?([^";]+)"?/i)
  const filename = match?.[1] ?? `splitkita-${publicId}.${format}`

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
