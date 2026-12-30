<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { onMount } from 'svelte'
  import QRCode from 'qrcode'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { Share2, Plus, Link2, Copy, MessageCircle, Send, CheckCircle2, Download, Lock, LoaderCircle } from 'lucide-svelte'
  import { formatMoney } from '$lib/money'
  import { toastStore } from '$lib/stores.svelte'
  import { settingsStore } from '$lib/settings.svelte'
  import { downloadBillExport, type ExportFormat } from '$lib/api/export'

  interface Props {
    title: string
    itemCount: number
    /** Kata satuan jumlah ("item" untuk split, "transaksi" untuk group). */
    unitLabel?: string
    memberCount: number
    total: number
    /** Khusus patungan: target total (opsional). */
    target?: number
    currency?: string
    shareUrl: string
    publicId: string
    /** Export Premium (bill premium ATAU viewer premium). */
    canExport?: boolean
    onUpgrade?: () => void
    onClose: () => void
  }

  let {
    title,
    itemCount,
    unitLabel = 'item',
    memberCount,
    total,
    target,
    currency = 'IDR',
    shareUrl,
    publicId,
    canExport = false,
    onUpgrade,
    onClose
  }: Props = $props()

  let exporting = $state<ExportFormat | null>(null)
  let exportError = $state('')
  let qrDataUrl = $state('')
  // Default format dari Config (premium); tetap bisa diganti sekali klik.
  let exportFormat = $state<ExportFormat>(settingsStore.value.export_format)

  onMount(() => {
    void QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0f0f13', light: '#ffffff' }
    })
      .then((url) => (qrDataUrl = url))
      .catch(() => {
        // QR gagal dibuat; link tetap bisa disalin.
      })
  })

  async function handleExport(format: ExportFormat) {
    if (!canExport) {
      onUpgrade?.()
      return
    }
    exporting = format
    exportError = ''
    try {
      await downloadBillExport(publicId, format)
    } catch (e) {
      exportError = e instanceof Error ? e.message : 'Export gagal'
    } finally {
      exporting = null
    }
  }

  const shareLine = $derived(
    target != null
      ? `Terkumpul ${formatMoney(total, currency)} dari ${formatMoney(target, currency)}`
      : `${formatMoney(total, currency)} · ${memberCount} orang`
  )

  function copyLink() {
    navigator.clipboard?.writeText(shareUrl).then(
      () => toastStore.show('✓ Link disalin!'),
      () => toastStore.show('Gagal menyalin link')
    )
  }

  async function systemShare() {
    const data = {
      title: `SplitKita — ${title || 'Split Bill'}`,
      text: `${title || 'Split Bill'} · ${shareLine}`,
      url: shareUrl
    }
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share(data)
        return
      } catch {
        // dibatalkan user -> diam
        return
      }
    }
    copyLink()
  }

  function openChannel(kind: 'wa' | 'tg') {
    const text = encodeURIComponent(`${title || 'Split Bill'} · ${shareLine}\n${shareUrl}`)
    const url = kind === 'wa' ? `https://wa.me/?text=${text}` : `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(`${title || 'Split Bill'} · ${shareLine}`)}`
    window.open(url, '_blank', 'noopener')
  }
</script>

<div
  class="sk-sheet-overlay"
  onclick={(e) => {
    if (e.target === e.currentTarget) onClose()
  }}
  transition:fade={{ duration: 200 }}
  role="presentation"
>
  <div
    class="sk-sheet sk-card"
    in:fly={{ y: 100, duration: 310, easing: cubicOut }}
    out:fly={{ y: 100, duration: 220 }}
  >
    <div class="w-9 h-1 rounded-full mx-auto mt-3 bg-sk-border"></div>

    <div class="flex items-center justify-between px-5 pt-4 mb-5">
      <h2 class="text-base font-bold flex items-center gap-2">
        <Icon icon={Share2} size={16} class="text-[#7c6aff]" />
        Bagikan Tagihan
      </h2>
      <button
        onclick={onClose}
        class="w-8 h-8 rounded-full border border-sk bg-sk-surface2 flex items-center justify-center text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all"
        aria-label="Tutup"
      >
        <Icon icon={Plus} size={13} strokeWidth={2.5} class="rotate-45" />
      </button>
    </div>

    <div class="px-5 pb-4">
      <div class="sk-card p-3 mb-4 flex items-center justify-between">
        <div>
          <div class="text-sm font-bold">{title || 'Split Bill'}</div>
          <div class="text-xs text-sk-text2 font-mono mt-0.5">
            {itemCount} {unitLabel} · {memberCount} orang
          </div>
        </div>
        <div class="text-right">
          <div class="text-base font-extrabold font-mono text-[#7c6aff]">{formatMoney(total, currency)}</div>
          <div class="text-[11px] text-sk-text2">{target != null ? 'Terkumpul' : 'Grand Total'}</div>
          {#if target != null}
            <div class="text-[11px] text-sk-text3">dari {formatMoney(target, currency)}</div>
          {/if}
        </div>
      </div>

      <p class="text-xs text-sk-text2 mb-4 leading-relaxed">
        Bagikan link ini ke semua peserta. Mereka bisa langsung lihat tagihan masing-masing tanpa perlu login.
      </p>

      <div class="flex items-center gap-2 bg-sk-surface2 border border-sk rounded-sk-sm px-3 py-2.5 mb-3">
        <Icon icon={Link2} size={13} strokeWidth={1.75} class="text-sk-text3 flex-shrink-0" />
        <span class="flex-1 text-xs font-mono text-sk-text2 overflow-hidden text-ellipsis whitespace-nowrap">
          {shareUrl}
        </span>
        <button type="button" onclick={copyLink} class="sk-btn-primary px-2.5 py-1 text-xs gap-1 flex-shrink-0">
          <Icon icon={Copy} size={11} strokeWidth={2.5} />
          Salin
        </button>
      </div>

      {#if qrDataUrl}
        <div class="flex items-center gap-3 p-3 rounded-sk-sm border border-sk bg-sk-surface2 mb-3">
          <img
            src={qrDataUrl}
            alt="QR code link tagihan"
            class="w-20 h-20 rounded-lg bg-white p-1 flex-shrink-0"
          />
          <div class="text-xs text-sk-text2 leading-relaxed">
            Scan QR untuk membuka tagihan di HP lain. Cocok saat ketemuan.
          </div>
        </div>
      {/if}

      <div class="grid grid-cols-3 gap-2">
        <button
          type="button"
          onclick={() => openChannel('wa')}
          class="flex items-center justify-center gap-1.5 py-2.5 rounded-sk-sm border border-sk bg-sk-surface2 text-xs font-semibold text-sk-text2 hover:border-[#7c6aff] hover:text-sk-text transition-all duration-200"
        >
          <Icon icon={MessageCircle} size={13} strokeWidth={1.75} />
          WhatsApp
        </button>
        <button
          type="button"
          onclick={() => openChannel('tg')}
          class="flex items-center justify-center gap-1.5 py-2.5 rounded-sk-sm border border-sk bg-sk-surface2 text-xs font-semibold text-sk-text2 hover:border-[#7c6aff] hover:text-sk-text transition-all duration-200"
        >
          <Icon icon={Send} size={13} strokeWidth={1.75} />
          Telegram
        </button>
        <button
          type="button"
          onclick={copyLink}
          class="flex items-center justify-center gap-1.5 py-2.5 rounded-sk-sm border border-sk bg-sk-surface2 text-xs font-semibold text-sk-text2 hover:border-[#7c6aff] hover:text-sk-text transition-all duration-200"
        >
          <Icon icon={Copy} size={13} strokeWidth={1.75} />
          Salin
        </button>
      </div>

      <div class="mt-4 pt-4 border-t border-sk">
        <div class="flex items-center justify-between mb-2">
          <div class="text-xs font-semibold text-sk-text2 flex items-center gap-1.5">
            <Icon icon={Download} size={12} /> Export
          </div>
          {#if !canExport}
            <span class="sk-tag sk-tag-violet text-[10px]">PRO</span>
          {/if}
        </div>
        <div class="flex gap-2">
          <div class="flex flex-shrink-0 overflow-hidden rounded-sk-sm border border-sk">
            {#each ['csv', 'pdf'] as const as fmt (fmt)}
              <button
                type="button"
                class="px-3 py-2.5 text-xs font-bold transition-all"
                class:bg-[#7c6aff]={exportFormat === fmt}
                class:text-white={exportFormat === fmt}
                class:text-sk-text2={exportFormat !== fmt}
                aria-pressed={exportFormat === fmt}
                onclick={() => (exportFormat = fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            {/each}
          </div>

          <button
            type="button"
            onclick={() => handleExport(exportFormat)}
            disabled={exporting != null}
            class="flex flex-1 items-center justify-center gap-1.5 py-2.5 rounded-sk-sm border border-sk bg-sk-surface2 text-xs font-semibold text-sk-text2 hover:border-[#7c6aff] hover:text-sk-text transition-all duration-200 disabled:opacity-50"
          >
            {#if exporting != null}
              <Icon icon={LoaderCircle} size={13} class="animate-spin" />
            {:else if canExport}
              <Icon icon={Download} size={13} strokeWidth={1.75} />
            {:else}
              <Icon icon={Lock} size={13} strokeWidth={1.75} />
            {/if}
            Export {exportFormat.toUpperCase()}
          </button>
        </div>
        {#if !canExport}
          <p class="text-[11px] text-sk-text3 mt-2">Export khusus Premium.</p>
        {:else if exportError}
          <p class="text-[11px] text-red-400 mt-2">{exportError}</p>
        {/if}
      </div>
    </div>

    <div class="px-5 pt-4 pb-8 border-t border-sk flex gap-2.5">
      <button type="button" onclick={onClose} class="sk-btn-ghost flex-1 py-3">Tutup</button>
      <button type="button" onclick={systemShare} class="sk-btn-primary flex-[2] py-3 gap-2">
        <Icon icon={CheckCircle2} size={14} strokeWidth={2} />
        Bagikan…
      </button>
    </div>
  </div>
</div>
