<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { ScanLine, Scan, Camera, FileImage, CheckCircle2, Plus, TriangleAlert } from 'lucide-svelte'
  import { formatMoney } from '$lib/money'
  import { downscaleImage, parseReceiptText, recognizeReceipt, type ParsedReceipt } from '$lib/ocr'

  interface Props {
    currency?: string
    onApply: (result: ParsedReceipt) => void
    onClose: () => void
  }

  let { currency = 'IDR', onApply, onClose }: Props = $props()

  type OcrStep = 'idle' | 'reading' | 'done'
  let ocrStep = $state<OcrStep>('idle')
  let stage = $state('')
  let progress = $state(0)
  let error = $state<string | null>(null)
  let detected = $state<ParsedReceipt | null>(null)
  let ocrSelected = $state<boolean[]>([])

  let fileInput = $state<HTMLInputElement | undefined>()
  let useCamera = $state(false)

  function pickFile(camera: boolean) {
    useCamera = camera
    fileInput?.click()
  }

  async function handleFile(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    ocrStep = 'reading'
    error = null
    progress = 0
    stage = 'Menyiapkan…'
    try {
      const small = await downscaleImage(file)
      stage = 'Membaca struk…'
      const text = await recognizeReceipt(small, (p) => {
        stage = p.stage
        progress = p.progress
      })
      const parsed = parseReceiptText(text, currency)
      if (parsed.items.length === 0) {
        error = 'Tidak ada item terbaca. Coba foto lebih tegak & terang, atau tambah manual.'
        ocrStep = 'idle'
        return
      }
      detected = parsed
      ocrSelected = parsed.items.map(() => true)
      ocrStep = 'done'
    } catch (err) {
      console.error(err)
      error = 'Gagal membaca struk. Coba lagi atau tambah manual.'
      ocrStep = 'idle'
    }
  }

  function close() {
    ocrStep = 'idle'
    error = null
    onClose()
  }

  function apply() {
    if (!detected) return
    onApply({
      ...detected,
      items: detected.items.filter((_, i) => ocrSelected[i])
    })
  }

  const selectedCount = $derived(ocrSelected.filter(Boolean).length)
  const adjFound = $derived(
    detected ? detected.tax + detected.serviceCharge + detected.discount : 0
  )
</script>

<div
  class="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-md"
  onclick={(e) => {
    if (e.target === e.currentTarget) close()
  }}
  transition:fade={{ duration: 200 }}
  role="presentation"
>
  <div
    class="w-full max-w-[420px] rounded-t-3xl sk-card max-h-[88vh] overflow-y-auto"
    in:fly={{ y: 100, duration: 310, easing: cubicOut }}
    out:fly={{ y: 100, duration: 220 }}
  >
    <div class="w-9 h-1 rounded-full mx-auto mt-3 bg-sk-border"></div>

    <div class="flex items-center justify-between px-5 pt-4 mb-5">
      <h2 class="text-base font-bold flex items-center gap-2">
        <Icon icon={ScanLine} size={16} class="text-[#7c6aff]" />
        Scan Struk
      </h2>
      <button
        onclick={close}
        class="w-8 h-8 rounded-full border border-sk bg-sk-surface2 flex items-center justify-center text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all"
        aria-label="Tutup"
      >
        <Icon icon={Plus} size={13} strokeWidth={2.5} class="rotate-45" />
      </button>
    </div>

    <div class="px-5 pb-4">
      {#if error}
        <div
          class="mb-4 px-3.5 py-2.5 rounded-sk-sm bg-red-500/8 border border-red-500/25 text-xs text-sk-text2 flex items-start gap-2"
        >
          <Icon icon={TriangleAlert} size={14} class="text-red-400 flex-shrink-0 mt-px" />
          <span>{error}</span>
        </div>
      {/if}

      {#if ocrStep === 'idle' || ocrStep === 'reading'}
        <div
          class="border-2 border-dashed border-sk rounded-sk p-8 mb-4 text-center hover:border-[#7c6aff] transition-all duration-200"
        >
          {#if ocrStep === 'reading'}
            <Icon icon={Scan} size={36} strokeWidth={1.25} class="text-[#7c6aff] mx-auto mb-3 animate-pulse" />
            <p class="text-sm font-semibold text-sk-text2 mb-1">{stage}</p>
            <div class="h-1.5 rounded-full bg-sk-surface2 overflow-hidden mt-4 mb-2">
              <div
                class="h-full rounded-full transition-all duration-300"
                style="width:{Math.round(progress * 100)}%;background:#7c6aff"
              ></div>
            </div>
            <p class="text-xs text-sk-text3">{Math.round(progress * 100)}% · seluruhnya di HP ini</p>
          {:else}
            <Icon icon={Scan} size={36} strokeWidth={1.25} class="text-sk-text3 mx-auto mb-3" />
            <p class="text-sm font-semibold text-sk-text2 mb-1">Drop foto struk di sini</p>
            <p class="text-xs text-sk-text3 mb-5">atau pilih dari galeri / ambil foto</p>
            <div class="flex gap-2 justify-center">
              <button type="button" onclick={() => pickFile(true)} class="sk-btn-primary px-4 py-2 text-xs gap-1.5">
                <Icon icon={Camera} size={13} strokeWidth={2} />
                Kamera
              </button>
              <button type="button" onclick={() => pickFile(false)} class="sk-btn-ghost px-4 py-2 text-xs gap-1.5">
                <Icon icon={FileImage} size={13} strokeWidth={1.75} />
                Galeri
              </button>
            </div>
          {/if}
        </div>
        <input
          type="file"
          accept="image/*"
          capture={useCamera ? 'environment' : undefined}
          class="hidden"
          aria-label="Pilih foto struk"
          bind:this={fileInput}
          onchange={handleFile}
        />
        <button type="button" onclick={close} class="w-full text-center text-xs text-sk-text2 hover:text-[#7c6aff] transition-colors">
          atau tambah manual
        </button>
      {:else if detected}
        <div class="mb-5">
          <div class="flex items-center gap-2 mb-3">
            <Icon icon={CheckCircle2} size={14} strokeWidth={2} class="text-green-400" />
            <span class="text-xs font-semibold text-sk-text2">
              {detected.items.length} item terbaca — pilih yang ingin ditambahkan
            </span>
          </div>

          <div class="flex flex-col gap-2">
            {#each detected.items as item, i}
              <button
                type="button"
                onclick={() => (ocrSelected[i] = !ocrSelected[i])}
                class="flex items-center gap-3 p-3 rounded-sk-sm border transition-all duration-150 text-left"
                class:border-[#7c6aff]={ocrSelected[i]}
                class:bg-[rgba(124,106,255,0.07)]={ocrSelected[i]}
                class:border-sk={!ocrSelected[i]}
                class:bg-sk-surface2={!ocrSelected[i]}
              >
                <div
                  class="w-5 h-5 rounded-md border-[1.5px] flex items-center justify-center flex-shrink-0 transition-all duration-150"
                  class:bg-[#7c6aff]={ocrSelected[i]}
                  class:border-[#7c6aff]={ocrSelected[i]}
                  class:border-sk={!ocrSelected[i]}
                >
                  {#if ocrSelected[i]}
                    <Icon icon={CheckCircle2} size={12} strokeWidth={2.5} class="text-white" />
                  {/if}
                </div>

                <span class="flex-1 text-sm font-semibold">{item.name}</span>
                <span class="text-[11px] font-mono text-sk-text2 flex-shrink-0">×{item.qty}</span>
                <span class="text-sm font-bold font-mono text-[#7c6aff] flex-shrink-0 ml-1">
                  {formatMoney(item.price, currency)}
                </span>
              </button>
            {/each}
          </div>

          {#if adjFound > 0}
            <p class="text-[11px] text-sk-text2 mt-3 leading-relaxed">
              Terdeteksi juga pajak/service/diskon — otomatis terisi bila masih kosong
              (tidak menimpa yang sudah diisi).
            </p>
          {/if}
        </div>

        <button
          type="button"
          onclick={apply}
          disabled={selectedCount === 0}
          class="w-full sk-btn-primary py-3 gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Icon icon={CheckCircle2} size={15} strokeWidth={2} />
          Tambahkan {selectedCount} Item ke Tagihan
        </button>
      {/if}
    </div>
  </div>
</div>
