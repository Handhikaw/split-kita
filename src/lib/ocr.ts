import { currencyMeta } from './money.ts'

/**
 * OCR struk on-device (Tesseract.js, tanpa server/vendor).
 *
 * Alur: file/kamera -> downscale -> recognize (teks) -> parseReceiptText
 * -> [{name, price minor-int, qty}] + adjustments. Kontrak keluar sama
 * persis dengan simulasi lama, jadi SplitOcrModal tidak berubah bentuk.
 */

// Tipe struktural minimal (hindari gesekan versi package).
interface OcrWorker {
  recognize(image: Blob): Promise<{ data: { text: string } }>
}

type LoggerMsg = { status: string; progress: number }

let workerPromise: Promise<OcrWorker> | null = null

export interface OcrProgress {
  /** Teks tahap untuk UI ("Membaca struk…", "Unduh model bahasa…"). */
  stage: string
  /** 0..1 */
  progress: number
}

function mapLogger(m: LoggerMsg): OcrProgress {
  const s = m.status ?? ''
  if (s.includes('loading tesseract core')) return { stage: 'Menyiapkan engine…', progress: m.progress * 0.2 }
  if (s.includes('loading language')) {
    return { stage: 'Unduh model bahasa… (sekali saja)', progress: 0.2 + m.progress * 0.2 }
  }
  if (s.includes('recognizing')) return { stage: 'Membaca struk…', progress: 0.4 + m.progress * 0.6 }
  return { stage: 'Memproses…', progress: m.progress }
}

async function ensureWorker(onProgress: (p: OcrProgress) => void): Promise<OcrWorker> {
  workerPromise ??= (async () => {
    const { createWorker } = await import('tesseract.js')
    const worker = (await createWorker(['ind', 'eng'], undefined, {
      logger: (m: LoggerMsg) => onProgress(mapLogger(m))
    })) as unknown as OcrWorker
    return worker
  })()
  return workerPromise
}

/** Kecilkan foto HP (max 2000px) agar tidak OOM + OCR lebih cepat. */
export async function downscaleImage(file: Blob, maxDim = 2000): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    if (scale >= 1) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('gagal proses gambar'))), 'image/jpeg', 0.92)
    )
  } finally {
    bitmap.close()
  }
}

export async function recognizeReceipt(image: Blob, onProgress: (p: OcrProgress) => void): Promise<string> {
  const worker = await ensureWorker(onProgress)
  const { data } = await worker.recognize(image)
  return data.text
}

// ─── Parser: teks struk -> items + adjustments ───

export interface ParsedItem {
  name: string
  /** Minor-int. */
  price: number
  qty: number
}

export interface ParsedReceipt {
  items: ParsedItem[]
  /** Minor-int. Hanya yang eksplisit tertulis (pajak, service, voucher). */
  tax: number
  serviceCharge: number
  discount: number
  subtotal: number
}

const FOOTER_RE =
  /SUBTOTAL|TOTAL|TUNAI|CASH|KEMBALI|CHANGE|PAJAK|PPN|TAX|VAT|SERVICE|SERV|CHARGE|DISC|DISKON|POTONGAN|\bPOT\b|VOUCHER|\bVC\b|HEMAT|BAYAR|PAYMENT|HARGA|DPP|\bQR\b|BCA|TRXID|TELPON?|TELP|LAYANAN|KONTAK|TERIMA\s*KASIH|THANK|POWERED|INSTAGRAM|\bLOC\b|DATANG|INVOICE|MEJA|TABLE|KASIR|PEGAWAI|ADMIN|^JAM\b|TANGGAL|DATE|TRANSACTION|CASHIER|BARANG|DESCRIPTION|\bAMT\b|NO\s*:|R\.?\s*NO|NPWP|CURRENT/

// Tanggal/waktu. Disengaja ketat agar "1.500.000" tidak lolos sebagai
// tanggal (butuh 3 grup angka): "04.04.24" kena, "1.500.000" tidak.
const DATE_GUARD = /(^|[^\d.])\d{1,2}[/.-]\d{1,2}[/.-](\d{4}|\d{2})(?![\d.])|\d{1,2}:\d{2}/

const TOKEN_RE = /\(?-?[\d][\d.,]*[A-Za-z]*\)?/g

function toMinorToken(tok: string, decimals: number): number {
  const neg = /^\(.*\)$/.test(tok.trim())
  const inner = tok.replace(/[()]/g, '')
  let v: number
  if (decimals === 0) {
    v = parseInt(inner.replace(/[.,]/g, ''), 10)
  } else {
    const parts = inner.split(/[.,]/)
    const fracRaw = parts.length > 1 ? parts.pop()! : ''
    const intRaw = parts.join('').replace(/\D/g, '')
    v = parseInt(intRaw || '0', 10) * 10 ** decimals + parseInt((fracRaw + '00').slice(0, decimals) || '0', 10)
  }
  if (!Number.isFinite(v)) return NaN
  return neg ? -v : v
}

/** Integer mentah token (untuk deteksi qty), abaikan pemisah. */
function rawInt(tok: string): number {
  return parseInt(tok.replace(/[(),.\-A-Za-z]/g, ''), 10)
}

function cleanName(line: string): string {
  return line
    .replace(TOKEN_RE, ' ')
    .replace(/\brp\b\.?/gi, ' ')
    .replace(/[*_×x:;,.\-–—+()|/@#"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseReceiptText(text: string, currency = 'IDR'): ParsedReceipt {
  const { decimals } = currencyMeta(currency)
  const out: ParsedReceipt = { items: [], tax: 0, serviceCharge: 0, discount: 0, subtotal: 0 }

  // Tesseract sering memisah nama dan harga ke baris berbeda
  // ("3 Kopi Susu..." / "75.000"). Dua penyangga menjembatani itu.
  let pendingName: string | null = null
  let pendingFooter: 'tax' | 'service' | 'discount' | null = null
  const clearPending = () => {
    pendingName = null
    pendingFooter = null
  }

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    // Baris murni pemisah/bingkai.
    if (/^[\s=÷\-_*.,:;|()\\/\\+]+$/.test(line)) continue
    if (DATE_GUARD.test(line)) {
      clearPending()
      continue
    }

    const u = line.toUpperCase()
    const tokens = line.match(TOKEN_RE) ?? []

    // ── Footer / noise berkeyword ──
    if (FOOTER_RE.test(u)) {
      if (tokens.length === 0) {
        // Nilai di baris berikut ("PPN" / "37.000").
        if (/SUBTOTAL/.test(u)) pendingFooter = null
        else if (/SERVICE|SERV|CHARGE/.test(u)) pendingFooter = 'service'
        else if (/DISC|DISKON|POTONGAN|\bPOT\b|VOUCHER|\bVC\b|HEMAT/.test(u)) pendingFooter = 'discount'
        else if (/PAJAK|PPN|TAX|VAT|DPP/.test(u)) pendingFooter = 'tax'
        else pendingFooter = null
        pendingName = null
        continue
      }
      clearPending()
      // "(10)" di "Subtotal (10)" adalah hitungan item, bukan nominal.
      const meaningful = tokens.filter((t) => !/^\(.*\)$/.test(t.trim()))
      if (/SUBTOTAL/.test(u)) {
        if (meaningful.length > 0) {
          const v = toMinorToken(meaningful[meaningful.length - 1], decimals)
          if (Number.isFinite(v)) out.subtotal = Math.abs(v)
        }
        continue
      }
      // Nilai setelah '=' terakhir ("PPN= 9,950"), else token terakhir.
      const eq = line.match(/=\s*\(?[\d.,]+\)?\s*$/)
      const valTok = eq ? eq[0].match(TOKEN_RE)!.pop()! : tokens[tokens.length - 1]
      const val = Math.abs(toMinorToken(valTok, decimals))
      if (!Number.isFinite(val)) continue
      if (/SERVICE|SERV|CHARGE/.test(u)) out.serviceCharge += val
      else if (/DISC|DISKON|POTONGAN|\bPOT\b|VOUCHER|\bVC\b|HEMAT/.test(u)) out.discount += val
      else if (/PAJAK|PPN|TAX|VAT|DPP/.test(u)) out.tax += val
      // TOTAL/TUNAI/KEMBALI/BAYAR/dll: diabaikan (bukan item, bukan adjustment).
      continue
    }

    const name = cleanName(line)
    const letters = (name.match(/[A-Za-z]/g) ?? []).length

    // Baris tanpa angka.
    if (tokens.length === 0) {
      // Header ("Nama restaurant") bisa jadi awal item multi-baris.
      pendingFooter = null
      pendingName = letters >= 2 ? name : null
      continue
    }

    // Baris angka saja (tanpa huruf).
    if (letters < 2) {
      if (pendingFooter) {
        const v = Math.abs(toMinorToken(tokens[tokens.length - 1], decimals))
        if (Number.isFinite(v)) {
          if (pendingFooter === 'tax') out.tax += v
          else if (pendingFooter === 'service') out.serviceCharge += v
          else out.discount += v
        }
        clearPending()
        continue
      }
      if (pendingName) {
        const merged = pendingName
        pendingName = null
        const parsed = parseItemTokens(tokens, decimals)
        if (parsed && parsed.price > 0) out.items.push({ name: merged, ...parsed })
        continue
      }
      continue // angka nyasar (tahun, nomor) tanpa konteks
    }

    // Baris lengkap: nama + angka.
    clearPending()
    const parsed = parseItemTokens(tokens, decimals)
    if (!parsed) {
      // Serpihan qty ("3 Kopi Susu...") — tunggu baris harga.
      pendingName = name
      continue
    }
    if (parsed.price <= 0) continue
    out.items.push({ name, ...parsed })
  }

  return out
}

/**
 * Token + nama bersih -> {qty, price} minor-int, atau null bila baris
 * hanya serpihan qty ("3 Kopi..." yang harganya di baris berikut).
 */
function parseItemTokens(
  tokens: string[],
  decimals: number
): { qty: number; price: number } | null {
  const minor = tokens.map((t) => toMinorToken(t, decimals))
  if (minor.some((v) => !Number.isFinite(v))) return null

  if (minor.length === 1) {
    const raw = rawInt(tokens[0])
    const hasDec = decimals > 0 && /[.,]/.test(tokens[0])
    if (!hasDec && raw <= 99) return null
    return { qty: 1, price: minor[0] }
  }

  if (minor.length === 2) {
    const first = rawInt(tokens[0])
    if (first >= 1 && first <= 99) return { qty: first, price: minor[1] }
    return { qty: 1, price: minor[1] }
  }

  // 3+: cari pola qty × unit = total ("2 49900 99800").
  for (let i = 0; i <= minor.length - 2; i++) {
    const q = rawInt(tokens[i])
    if (q >= 1 && q <= 99 && q * minor[i + 1] === minor[minor.length - 1]) {
      return { qty: q, price: minor[i + 1] }
    }
  }
  const first = rawInt(tokens[0])
  return { qty: first >= 1 && first <= 99 ? first : 1, price: minor[minor.length - 1] }
}
