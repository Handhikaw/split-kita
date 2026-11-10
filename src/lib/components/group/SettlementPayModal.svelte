<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { untrack } from 'svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import MoneyInput from '$lib/components/ui/MoneyInput.svelte'
  import { CheckCircle2, HandCoins, X } from 'lucide-svelte'
  import { formatMoney } from '$lib/money'

  interface Props {
    from: string
    to: string
    /** Minor-int: sisa utang yang disarankan. */
    maxAmount: number
    currency?: string
    onClose: () => void
    onSubmit: (amount: number, note: string) => void
  }

  let { from, to, maxAmount, currency = 'IDR', onClose, onSubmit }: Props = $props()

  let amount = $state<number | null>(untrack(() => maxAmount))
  let note = $state('')

  const tooMuch = $derived((amount ?? 0) > maxAmount)
  const canSubmit = $derived((amount ?? 0) > 0 && !tooMuch)

  function submit() {
    if (!canSubmit || amount == null) return
    onSubmit(amount, note.trim())
  }
</script>

<div
  class="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-md"
  onclick={(e) => {
    if (e.target === e.currentTarget) onClose()
  }}
  transition:fade={{ duration: 200 }}
  role="presentation"
>
  <div
    class="w-full max-w-[420px] rounded-t-3xl max-h-[90vh] overflow-y-auto"
    style="background:var(--sk-surface);border:1px solid var(--sk-border)"
    in:fly={{ y: 100, duration: 320, easing: cubicOut }}
    out:fly={{ y: 100, duration: 240 }}
  >
    <div class="w-9 h-1 rounded-full mx-auto mt-3 bg-sk-border"></div>

    <div class="flex items-center justify-between px-5 pt-4 mb-1">
      <h2 class="text-[17px] font-bold flex items-center gap-2">
        <Icon icon={HandCoins} size={18} /> Bayar Utang
      </h2>
      <button
        type="button"
        onclick={onClose}
        class="w-8 h-8 rounded-full flex items-center justify-center border border-sk bg-sk-surface2 text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all"
        aria-label="Tutup"
      >
        <Icon icon={X} size={15} />
      </button>
    </div>
    <p class="px-5 text-xs text-sk-text2 mb-4">
      <strong class="text-sk-text">{from}</strong> ke <strong class="text-sk-text">{to}</strong>
    </p>

    <div class="px-5 pb-4 flex flex-col gap-3.5">
      <div class="flex items-center justify-between text-xs">
        <span class="text-sk-text2">Sisa utang</span>
        <strong class="font-mono">{formatMoney(maxAmount, currency)}</strong>
      </div>

      <div>
        <label for="settleAmount" class="sk-label">Nominal dibayar</label>
        <MoneyInput
          id="settleAmount"
          bind:value={amount}
          {currency}
          placeholder="0"
          label="Nominal pembayaran"
          class="text-base font-bold"
        />
        {#if tooMuch}
          <p class="text-[11px] text-red-400 mt-1">Melebihi sisa utang.</p>
        {:else}
          <p class="text-[11px] text-sk-text3 mt-1">Boleh sebagian, tidak harus penuh.</p>
        {/if}
      </div>

      <div>
        <label for="settleNote" class="sk-label">Catatan (opsional)</label>
        <input
          id="settleNote"
          type="text"
          bind:value={note}
          maxlength={120}
          placeholder="cth. transfer BCA"
          class="sk-input text-sm"
        />
      </div>
    </div>

    <div class="px-5 pt-4 pb-8 border-t border-sk">
      <button
        type="button"
        onclick={submit}
        disabled={!canSubmit}
        class="w-full sk-btn-primary py-3 gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Icon icon={CheckCircle2} size={16} strokeWidth={2} /> Catat Pembayaran
      </button>
    </div>
  </div>
</div>
