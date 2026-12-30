<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import Icon from '$lib/components/ui/Icon.svelte'
  import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte'
  import CurrencyPicker from '$lib/components/ui/CurrencyPicker.svelte'
  import { ArrowLeft, Check, LoaderCircle, Lock, Sparkles } from 'lucide-svelte'
  import { CURRENCIES } from '$lib/currencies'
  import { DEFAULT_CATEGORY_NAMES } from '$lib/types'
  import { fetchMe, getProfile } from '$lib/identity'
  import {
    loadSettings,
    persistDateFormat,
    persistTheme,
    setCachedSettings,
    settingsStore
  } from '$lib/settings.svelte'
  import { theme, toastStore } from '$lib/stores.svelte'
  import {
    updateSettingsApi,
    type DateFormat,
    type ExportFormat,
    type ReminderTone
  } from '$lib/api/settings'
  import { toUserMessage } from '$lib/api/client'
  import type { BillType, Currency } from '$lib/types'

  const FAVORITE_LIMIT = 4
  const CATEGORY_LIMIT = 6

  const THEME_OPTIONS = [
    { id: 'dark', label: 'Dark' },
    { id: 'light', label: 'Light' },
    { id: 'system', label: 'System' }
  ] as const

  const BILL_TYPE_OPTIONS = [
    { id: 'split', label: 'Split Bill' },
    { id: 'group', label: 'Group Bill' },
    { id: 'goal', label: 'Patungan' }
  ] as const

  const DATE_FORMAT_OPTIONS = [
    { id: '', label: 'Ringkas' },
    { id: 'dmy', label: 'DD/MM/YYYY' },
    { id: 'mdy', label: 'MM/DD/YYYY' }
  ] as const

  const REMINDER_TONE_OPTIONS = [
    { id: 'friendly', label: 'Santai' },
    { id: 'formal', label: 'Formal' }
  ] as const

  let premium = $state(getProfile()?.is_premium ?? false)
  let loading = $state(true)
  let saving = $state(false)
  let error = $state('')

  let defaultCurrency = $state<Currency>('IDR')
  let favorites = $state<Currency[]>([])
  let defaultBillType = $state<BillType>('split')
  let taxPercent = $state('0')
  let servicePercent = $state('0')
  let favoriteCategories = $state<string[]>([])
  let dateFormat = $state<DateFormat>('')
  let exportFormat = $state<ExportFormat>('pdf')
  let reminderInclude = $state(true)
  let reminderTone = $state<ReminderTone>('friendly')

  let initial = $state({
    currency: 'IDR' as Currency,
    favorites: [] as Currency[],
    billType: 'split' as BillType,
    tax: '0',
    service: '0',
    categories: [] as string[],
    exportFormat: 'pdf' as ExportFormat,
    reminderInclude: true,
    reminderTone: 'friendly' as ReminderTone
  })

  const dirty = $derived(
    defaultCurrency !== initial.currency ||
      favorites.slice().sort().join(',') !== initial.favorites.slice().sort().join(',') ||
      defaultBillType !== initial.billType ||
      taxPercent.trim() !== initial.tax ||
      servicePercent.trim() !== initial.service ||
      favoriteCategories.slice().sort().join(',') !== initial.categories.slice().sort().join(',') ||
      exportFormat !== initial.exportFormat ||
      reminderInclude !== initial.reminderInclude ||
      reminderTone !== initial.reminderTone
  )

  onMount(async () => {
    // loadSettings memastikan token anonymous/Google sudah ada dulu,
    // baru fetchMe bisa membaca status premium dengan benar.
    const settings = await loadSettings(true)
    const fresh = await fetchMe().catch(() => null)
    if (fresh) premium = fresh.is_premium

    defaultCurrency = settings.default_currency
    favorites = [...settings.favorite_currencies]
    defaultBillType = settings.default_bill_type
    taxPercent = String(settings.default_tax_percent)
    servicePercent = String(settings.default_service_percent)
    favoriteCategories = [...settings.favorite_categories]
    dateFormat = settings.date_format
    exportFormat = settings.export_format
    reminderInclude = settings.reminder_include_amount
    reminderTone = settings.reminder_tone
    initial = {
      currency: defaultCurrency,
      favorites: [...favorites],
      billType: defaultBillType,
      tax: taxPercent.trim(),
      service: servicePercent.trim(),
      categories: [...favoriteCategories],
      exportFormat,
      reminderInclude,
      reminderTone
    }
    error = settingsStore.error
    loading = false
  })

  function chooseTheme(mode: 'dark' | 'light' | 'system') {
    theme.setMode(mode)
    void persistTheme(mode)
  }

  function chooseDateFormat(mode: DateFormat) {
    dateFormat = mode
    void persistDateFormat(mode)
  }

  function toggleFavorite(code: Currency) {
    if (!premium) {
      goto('/upgrade')
      return
    }

    if (favorites.includes(code)) {
      favorites = favorites.filter((c) => c !== code)
      return
    }
    if (favorites.length >= FAVORITE_LIMIT) {
      toastStore.show(`Maksimal ${FAVORITE_LIMIT} favorit`)
      return
    }
    favorites = [...favorites, code]
  }

  function toggleCategory(name: string) {
    if (!premium) {
      goto('/upgrade')
      return
    }

    if (favoriteCategories.includes(name)) {
      favoriteCategories = favoriteCategories.filter((c) => c !== name)
      return
    }
    if (favoriteCategories.length >= CATEGORY_LIMIT) {
      toastStore.show(`Maksimal ${CATEGORY_LIMIT} kategori favorit`)
      return
    }
    favoriteCategories = [...favoriteCategories, name]
  }

  function parsePercent(input: string): number | null {
    const value = Number(input.replace(',', '.').trim())
    return Number.isFinite(value) ? value : null
  }

  async function save() {
    if (!premium || !dirty || saving) return

    const tax = parsePercent(taxPercent)
    const service = parsePercent(servicePercent)
    if (tax == null || service == null || tax < 0 || tax > 100 || service < 0 || service > 100) {
      error = 'Pajak dan service harus di antara 0 dan 100.'
      return
    }

    saving = true
    error = ''
    try {
      const res = await updateSettingsApi({
        default_currency: defaultCurrency,
        favorite_currencies: favorites,
        default_bill_type: defaultBillType,
        default_tax_percent: tax,
        default_service_percent: service,
        favorite_categories: favoriteCategories,
        export_format: exportFormat,
        reminder_include_amount: reminderInclude,
        reminder_tone: reminderTone
      })
      setCachedSettings(res)
      defaultCurrency = res.default_currency
      favorites = [...res.favorite_currencies]
      defaultBillType = res.default_bill_type
      taxPercent = String(res.default_tax_percent)
      servicePercent = String(res.default_service_percent)
      favoriteCategories = [...res.favorite_categories]
      exportFormat = res.export_format
      reminderInclude = res.reminder_include_amount
      reminderTone = res.reminder_tone
      initial = {
        currency: defaultCurrency,
        favorites: [...favorites],
        billType: defaultBillType,
        tax: taxPercent.trim(),
        service: servicePercent.trim(),
        categories: [...favoriteCategories],
        exportFormat,
        reminderInclude,
        reminderTone
      }
      toastStore.show('✓ Pengaturan disimpan')
    } catch (e) {
      error = toUserMessage(e)
    } finally {
      saving = false
    }
  }
</script>

<svelte:head>
  <title>SplitKita — Pengaturan</title>
</svelte:head>

<div class="min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom))]">
  <header class="px-5 pt-12 pb-0 flex items-center justify-between">
    <a
      href="/dashboard"
      class="w-9 h-9 flex items-center justify-center rounded-sk-sm border border-sk bg-sk-surface text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all no-underline"
      aria-label="Kembali"
    >
      <Icon icon={ArrowLeft} size={18} />
    </a>
    <div class="text-[17px] font-extrabold tracking-tight">Pengaturan</div>
    <ThemeToggle />
  </header>

  <div class="px-5 pt-8 pb-4 animate-fade-up animate-fade-up-1">
    <h1 class="text-2xl font-extrabold tracking-tight mb-1">Config</h1>
    <p class="text-sm text-sk-text2 leading-relaxed">
      Atur default tagihan dan preferensi akun kamu.
    </p>
  </div>

  {#if loading}
    <div class="px-5 pt-10 flex items-center justify-center gap-2 text-sm text-sk-text2">
      <Icon icon={LoaderCircle} size={16} class="animate-spin" /> Memuat pengaturan…
    </div>
  {:else}
    <div class="px-5 flex flex-col gap-4">
      {#if !premium}
        <div class="sk-card p-4">
          <div class="flex items-center gap-2 text-sm font-bold mb-1.5">
            <Icon icon={Lock} size={14} class="text-[#7c6aff]" /> Config khusus Premium
          </div>
          <p class="text-xs text-sk-text3 leading-relaxed mb-3">
            Default mata uang, tipe tagihan, pajak/service, dan kategori bisa diatur
            setelah akun kamu jadi Pro.
          </p>
          <a href="/upgrade" class="sk-btn-primary text-xs px-4 py-2.5 no-underline inline-flex">
            <Icon icon={Sparkles} size={13} /> Upgrade ke Pro
          </a>
        </div>
      {/if}

      <!-- ── Tampilan (free) ── -->
      <section class="flex flex-col gap-3">
        <div
          class="flex items-center gap-2 text-xs font-semibold text-sk-text3 uppercase tracking-widest font-mono
                before:flex-1 before:h-px before:bg-sk-border after:flex-1 after:h-px after:bg-sk-border"
        >
          Tampilan
        </div>

        <div class="sk-card p-4">
          <div class="text-sm font-bold mb-1">Tema</div>
          <div class="text-xs text-sk-text3 mb-3">Tersimpan di akun, ikut di device lain.</div>
          <div class="grid grid-cols-3 gap-2">
            {#each THEME_OPTIONS as opt (opt.id)}
              <button
                type="button"
                class="rounded-sk-sm border py-2.5 text-xs font-bold transition-all"
                class:border-[#7c6aff]={theme.mode === opt.id}
                class:bg-[rgba(124,106,255,0.10)]={theme.mode === opt.id}
                class:text-[#7c6aff]={theme.mode === opt.id}
                class:border-sk={theme.mode !== opt.id}
                class:text-sk-text2={theme.mode !== opt.id}
                aria-pressed={theme.mode === opt.id}
                onclick={() => chooseTheme(opt.id)}
              >
                {opt.label}
              </button>
            {/each}
          </div>

          <div class="mt-4 border-t border-sk pt-3">
            <div class="text-sm font-bold mb-1">Format tanggal</div>
            <div class="text-xs text-sk-text3 mb-3">Berlaku untuk tanggal yang tampil di app.</div>
            <div class="grid grid-cols-3 gap-2">
              {#each DATE_FORMAT_OPTIONS as opt (opt.id)}
                <button
                  type="button"
                  class="rounded-sk-sm border py-2.5 text-[11px] font-bold transition-all"
                  class:border-[#7c6aff]={dateFormat === opt.id}
                  class:bg-[rgba(124,106,255,0.10)]={dateFormat === opt.id}
                  class:text-[#7c6aff]={dateFormat === opt.id}
                  class:border-sk={dateFormat !== opt.id}
                  class:text-sk-text2={dateFormat !== opt.id}
                  aria-pressed={dateFormat === opt.id}
                  onclick={() => chooseDateFormat(opt.id)}
                >
                  {opt.label}
                </button>
              {/each}
            </div>
          </div>
        </div>
      </section>

      <!-- ── Preferensi Tagihan (premium) ── -->
      <section class="flex flex-col gap-3">
        <div
          class="flex items-center gap-2 text-xs font-semibold text-sk-text3 uppercase tracking-widest font-mono
                before:flex-1 before:h-px before:bg-sk-border after:flex-1 after:h-px after:bg-sk-border"
        >
          Preferensi Tagihan
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <div class="text-sm font-bold">Mata uang default</div>
              <div class="text-xs text-sk-text3">Dipilih otomatis saat buat tagihan baru.</div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          {#if premium}
            <CurrencyPicker bind:value={defaultCurrency} premium={true} />
          {:else}
            <button
              type="button"
              class="sk-input flex w-full items-center justify-between opacity-70"
              onclick={() => goto('/upgrade')}
            >
              <span class="text-sm font-bold">🇮🇩 IDR</span>
              <Icon icon={Lock} size={14} class="text-sk-text3" />
            </button>
          {/if}
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Favorit mata uang</div>
              <div class="text-xs text-sk-text3">
                Maksimal {FAVORITE_LIMIT}, tampil sebagai pilihan cepat.
              </div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <div class="grid grid-cols-3 gap-2">
            {#each CURRENCIES as cur (cur.code)}
              <button
                type="button"
                class="flex items-center justify-center gap-1.5 rounded-sk-sm border py-2.5 text-xs font-bold transition-all"
                class:border-[#7c6aff]={favorites.includes(cur.code)}
                class:bg-[rgba(124,106,255,0.10)]={favorites.includes(cur.code)}
                class:text-[#7c6aff]={favorites.includes(cur.code)}
                class:border-sk={!favorites.includes(cur.code)}
                class:text-sk-text2={!favorites.includes(cur.code)}
                aria-pressed={favorites.includes(cur.code)}
                onclick={() => toggleFavorite(cur.code)}
              >
                <span class="text-base leading-none">{cur.flag}</span>
                {cur.code}
                {#if favorites.includes(cur.code)}
                  <Icon icon={Check} size={12} />
                {/if}
              </button>
            {/each}
          </div>

          {#if premium}
            <p class="mt-2 text-xs text-sk-text3">{favorites.length}/{FAVORITE_LIMIT} dipilih</p>
          {/if}
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Tipe tagihan default</div>
              <div class="text-xs text-sk-text3">Langsung terpilih saat buka Create.</div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <div class="grid grid-cols-3 gap-2">
            {#each BILL_TYPE_OPTIONS as opt (opt.id)}
              <button
                type="button"
                class="rounded-sk-sm border py-2.5 text-xs font-bold transition-all"
                class:border-[#7c6aff]={defaultBillType === opt.id}
                class:bg-[rgba(124,106,255,0.10)]={defaultBillType === opt.id}
                class:text-[#7c6aff]={defaultBillType === opt.id}
                class:border-sk={defaultBillType !== opt.id}
                class:text-sk-text2={defaultBillType !== opt.id}
                aria-pressed={defaultBillType === opt.id}
                disabled={!premium}
                onclick={() => premium && (defaultBillType = opt.id)}
              >
                {opt.label}
              </button>
            {/each}
          </div>
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Pajak & service default</div>
              <div class="text-xs text-sk-text3">Preset persen saat atur penyesuaian split bill.</div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="sk-label" for="taxPercent">Pajak / PPN</label>
              <div class="relative">
                <input
                  id="taxPercent"
                  class="sk-input pr-8 text-sm"
                  inputmode="decimal"
                  placeholder="0"
                  disabled={!premium}
                  bind:value={taxPercent}
                />
                <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-sk-text3">%</span>
              </div>
            </div>
            <div>
              <label class="sk-label" for="servicePercent">Service</label>
              <div class="relative">
                <input
                  id="servicePercent"
                  class="sk-input pr-8 text-sm"
                  inputmode="decimal"
                  placeholder="0"
                  disabled={!premium}
                  bind:value={servicePercent}
                />
                <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-sk-text3">%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Kategori favorit</div>
              <div class="text-xs text-sk-text3">
                Maksimal {CATEGORY_LIMIT}, tampil lebih dulu di form pengeluaran.
              </div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <div class="flex flex-wrap gap-2">
            {#each DEFAULT_CATEGORY_NAMES as name (name)}
              <button
                type="button"
                class="rounded-sk-pill border px-3 py-1.5 text-xs font-semibold transition-all"
                class:border-[#7c6aff]={favoriteCategories.includes(name)}
                class:bg-[rgba(124,106,255,0.10)]={favoriteCategories.includes(name)}
                class:text-[#7c6aff]={favoriteCategories.includes(name)}
                class:border-sk={!favoriteCategories.includes(name)}
                class:text-sk-text2={!favoriteCategories.includes(name)}
                aria-pressed={favoriteCategories.includes(name)}
                onclick={() => toggleCategory(name)}
              >
                {name}
              </button>
            {/each}
          </div>

          {#if premium}
            <p class="mt-2 text-xs text-sk-text3">
              {favoriteCategories.length}/{CATEGORY_LIMIT} dipilih
            </p>
          {/if}
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Format export default</div>
              <div class="text-xs text-sk-text3">Terpilih otomatis saat buka menu Export.</div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-2">
            {#each (['csv', 'pdf'] as const) as opt (opt)}
              <button
                type="button"
                class="rounded-sk-sm border py-2.5 text-xs font-bold uppercase transition-all"
                class:border-[#7c6aff]={exportFormat === opt}
                class:bg-[rgba(124,106,255,0.10)]={exportFormat === opt}
                class:text-[#7c6aff]={exportFormat === opt}
                class:border-sk={exportFormat !== opt}
                class:text-sk-text2={exportFormat !== opt}
                aria-pressed={exportFormat === opt}
                disabled={!premium}
                onclick={() => premium && (exportFormat = opt)}
              >
                {opt.toUpperCase()}
              </button>
            {/each}
          </div>
        </div>

        <div class="sk-card p-4">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <div class="text-sm font-bold">Pesan pengingat WhatsApp</div>
              <div class="text-xs text-sk-text3">Dipakai saat menekan tombol Ingatkan.</div>
            </div>
            {#if !premium}
              <span class="sk-tag sk-tag-violet flex-shrink-0"><Icon icon={Sparkles} size={10} /> PRO</span>
            {/if}
          </div>

          <label class="mb-3 flex items-center justify-between gap-3">
            <span class="text-sm text-sk-text2">Sertakan nominal</span>
            <input
              type="checkbox"
              class="h-4 w-4 accent-[#7c6aff]"
              bind:checked={reminderInclude}
              disabled={!premium}
            />
          </label>

          <div class="text-xs font-semibold text-sk-text2 mb-2">Gaya pesan</div>
          <div class="grid grid-cols-2 gap-2">
            {#each REMINDER_TONE_OPTIONS as opt (opt.id)}
              <button
                type="button"
                class="rounded-sk-sm border py-2.5 text-xs font-bold transition-all"
                class:border-[#7c6aff]={reminderTone === opt.id}
                class:bg-[rgba(124,106,255,0.10)]={reminderTone === opt.id}
                class:text-[#7c6aff]={reminderTone === opt.id}
                class:border-sk={reminderTone !== opt.id}
                class:text-sk-text2={reminderTone !== opt.id}
                aria-pressed={reminderTone === opt.id}
                disabled={!premium}
                onclick={() => premium && (reminderTone = opt.id)}
              >
                {opt.label}
              </button>
            {/each}
          </div>
        </div>
      </section>

      <!-- ── Segera hadir ── -->
      <section class="flex flex-col gap-3">
        <div
          class="flex items-center gap-2 text-xs font-semibold text-sk-text3 uppercase tracking-widest font-mono
                before:flex-1 before:h-px before:bg-sk-border after:flex-1 after:h-px after:bg-sk-border"
        >
          Segera Hadir
        </div>

        <div class="sk-card divide-y divide-sk">
          {#each ['Privasi share', 'Auto-archive'] as label}
            <div class="flex items-center justify-between gap-3 px-4 py-3">
              <span class="text-sm text-sk-text2">{label}</span>
              <span class="flex items-center gap-1.5">
                <span class="sk-tag sk-tag-violet"><Icon icon={Sparkles} size={10} /> PRO</span>
                <span class="text-[11px] text-sk-text3">Soon</span>
              </span>
            </div>
          {/each}
          <p class="px-4 py-3 text-xs text-sk-text3">
            Butuh dukungan backend (enforcement akses & arsip) — menyusul.
          </p>
        </div>
      </section>

      {#if error}
        <p class="text-xs text-red-400 leading-relaxed">{error}</p>
      {/if}

      {#if premium}
        <button
          type="button"
          class="sk-btn-primary w-full py-3"
          disabled={!dirty || saving}
          onclick={save}
        >
          {#if saving}
            <Icon icon={LoaderCircle} size={15} class="animate-spin" /> Menyimpan…
          {:else if dirty}
            Simpan Perubahan
          {:else}
            Tersimpan
          {/if}
        </button>
      {/if}
    </div>
  {/if}
</div>
