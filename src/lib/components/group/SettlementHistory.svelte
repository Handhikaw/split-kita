<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte'
  import { formatMoney } from '$lib/money'
  import { formatActivityTime } from '$lib/time'
  import { Check, Trash2 } from 'lucide-svelte'
  import type { SettlementPaymentView } from '$lib/api/settlement'

  interface Props {
    payments: SettlementPaymentView[]
    currency?: string
    canDelete?: boolean
    onDelete: (id: number) => void
  }

  let { payments, currency = 'IDR', canDelete = false, onDelete }: Props = $props()

  const newestFirst = $derived([...payments].reverse())
</script>

<div class="flex flex-col gap-2">
  {#each newestFirst as p (p.id)}
    <div class="sk-card flex items-center gap-3 p-3.5">
      <div class="w-9 h-9 rounded-full flex items-center justify-center bg-[rgba(106,255,212,0.12)] text-[#6affd4] flex-shrink-0">
        <Icon icon={Check} size={14} strokeWidth={2.5} />
      </div>

      <div class="flex-1 min-w-0">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-sm font-semibold truncate">
            {p.from} <span class="text-sk-text3">→</span> {p.to}
          </span>
          <span class="text-sm font-bold font-mono text-[#6affd4] flex-shrink-0">
            {formatMoney(p.amount, currency)}
          </span>
        </div>
        <div class="text-[11px] text-sk-text3 flex items-center gap-1.5 mt-0.5">
          <span>Lunas {formatActivityTime(p.paidAt)}</span>
          {#if p.note}
            <span>·</span>
            <span class="truncate">{p.note}</span>
          {/if}
        </div>
      </div>

      {#if canDelete}
        <button
          type="button"
          onclick={() => onDelete(p.id)}
          class="w-7 h-7 rounded-lg border border-sk flex items-center justify-center text-sk-text3 hover:text-red-400 hover:border-red-400 hover:bg-red-500/10 transition-all flex-shrink-0"
          aria-label="Hapus pelunasan {p.from} ke {p.to}"
        >
          <Icon icon={Trash2} size={13} strokeWidth={1.75} />
        </button>
      {/if}
    </div>
  {/each}
</div>
