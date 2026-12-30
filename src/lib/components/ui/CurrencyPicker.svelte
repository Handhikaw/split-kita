<script lang="ts">
  import { fly, fade } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-svelte'
  import { CURRENCIES, currencyOption, rememberCurrency } from '$lib/currencies'
  import { settingsStore } from '$lib/settings.svelte'
  import { getProfile } from '$lib/identity'
  import type { Currency } from '$lib/types'

  interface Props {
    value: Currency
    id?: string
    disabled?: boolean
    /** Override status premium (settings page memakai state sendiri). */
    premium?: boolean
  }

  let {
    value = $bindable('IDR'),
    id,
    disabled = false,
    premium = getProfile()?.is_premium ?? false
  }: Props = $props()

  let open = $state(false)
  let search = $state('')

  const selected = $derived(currencyOption(value))
  const favorites = $derived(settingsStore.value.favorite_currencies.map(currencyOption))
  const filtered = $derived.by(() => {
    const q = search.trim().toLowerCase()
    if (!q) return CURRENCIES
    return CURRENCIES.filter(
      (c) => c.code.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
    )
  })

  function choose(code: Currency) {
    value = code
    rememberCurrency(code)
    open = false
    search = ''
  }
</script>

<button
  {id}
  type="button"
  {disabled}
  class="sk-input flex items-center justify-between gap-2 text-left disabled:opacity-60"
  aria-label="Pilih mata uang"
  aria-haspopup="dialog"
  onclick={() => (open = true)}
>
  <span class="flex min-w-0 items-center gap-2">
    <span class="text-lg leading-none">{selected.flag}</span>
    <span class="text-sm font-bold">{selected.code}</span>
    <span class="text-xs text-sk-text3 truncate">{selected.label}</span>
  </span>
  <Icon icon={ChevronDown} size={16} class="flex-shrink-0 text-sk-text3" />
</button>

{#if open}
  <div
    class="sk-sheet-overlay"
    role="presentation"
    transition:fade={{ duration: 160 }}
    onclick={(e) => {
      if (e.target === e.currentTarget) open = false
    }}
  >
    <div
      class="sk-sheet sk-card"
      role="dialog"
      aria-modal="true"
      aria-label="Pilih mata uang"
      transition:fly={{ y: 80, duration: 260, easing: cubicOut }}
    >
      <div class="mx-auto mt-3 h-1 w-9 rounded-full bg-sk-border"></div>

      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 class="text-base font-bold">Mata uang</h2>
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-full border border-sk bg-sk-surface2 text-sk-text2 transition-all hover:border-[#7c6aff] hover:text-[#7c6aff]"
          aria-label="Tutup"
          onclick={() => (open = false)}
        >
          <Icon icon={X} size={15} />
        </button>
      </div>

      {#if favorites.length > 0}
        <div class="px-5 pb-2">
          <div class="sk-label">Favorit</div>
          <div class="flex flex-wrap gap-2">
            {#each favorites as f (f.code)}
              <button
                type="button"
                class="flex items-center gap-1.5 rounded-sk-pill border px-3 py-1.5 text-xs font-bold transition-all"
                class:border-[#7c6aff]={value === f.code}
                class:bg-[rgba(124,106,255,0.10)]={value === f.code}
                class:text-[#7c6aff]={value === f.code}
                class:border-sk={value !== f.code}
                class:text-sk-text2={value !== f.code}
                onclick={() => choose(f.code)}
              >
                <span class="text-sm leading-none">{f.flag}</span> {f.code}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <div class="px-5 pb-3">
        <div class="relative">
          <Icon
            icon={Search}
            size={15}
            class="absolute left-3 top-1/2 -translate-y-1/2 text-sk-text3"
          />
          <input
            class="sk-input pl-9 text-sm"
            placeholder="Cari mata uang…"
            aria-label="Cari mata uang"
            bind:value={search}
          />
        </div>
      </div>

      <div class="max-h-[45vh] overflow-y-auto px-3 pb-3 overscroll-contain">
        {#each filtered as cur (cur.code)}
          <button
            type="button"
            class="flex w-full items-center gap-3 rounded-sk-sm px-3 py-2.5 text-left transition-colors hover:bg-sk-surface2"
            onclick={() => choose(cur.code)}
          >
            <span class="text-xl leading-none">{cur.flag}</span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-bold">{cur.code}</span>
              <span class="block text-xs text-sk-text3">{cur.label}</span>
            </span>
            {#if cur.code === value}
              <Icon icon={Check} size={16} class="text-[#7c6aff]" />
            {/if}
          </button>
        {/each}

        {#if filtered.length === 0}
          <p class="py-4 text-center text-xs text-sk-text3">Tidak ditemukan.</p>
        {/if}
      </div>

      {#if !premium}
        <div class="border-t border-sk px-5 py-4">
          <p class="flex items-center gap-1.5 text-xs text-sk-text3">
            <Icon icon={Sparkles} size={12} class="text-[#7c6aff]" />
            Favorit mata uang khusus Premium.
            <a href="/upgrade" class="font-semibold text-[#7c6aff] no-underline hover:underline">
              Upgrade
            </a>
          </p>
        </div>
      {/if}
    </div>
  </div>
{/if}
