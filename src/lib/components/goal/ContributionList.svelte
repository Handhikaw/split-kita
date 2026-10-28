<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte'
  import { formatMoney } from '$lib/money'
  import { formatActivityTime } from '$lib/time'
  import { GRADIENTS } from '$lib/stores.svelte'
  import { Trash2 } from 'lucide-svelte'
  import type { GoalContribution, GoalParticipant } from '$lib/api/goal'

  interface Props {
    contributions: GoalContribution[]
    participants: GoalParticipant[]
    currency?: string
    readOnly?: boolean
    onDelete: (id: number) => void
  }

  let { contributions, participants, currency = 'IDR', readOnly = false, onDelete }: Props =
    $props()

  const gradById = $derived(new Map(participants.map((p) => [p.id, p.grad])))
  const newestFirst = $derived([...contributions].reverse())

  function gradFor(id: number): string {
    return gradById.get(id) ?? GRADIENTS[id % GRADIENTS.length]
  }
</script>

<div class="flex flex-col gap-2">
  {#each newestFirst as c (c.id)}
    <div class="sk-card flex items-center gap-3 p-3.5">
      <div
        class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
        style="background:{gradFor(c.participantId)}"
      >
        {c.name[0] ?? '?'}
      </div>

      <div class="flex-1 min-w-0">
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-sm font-semibold truncate">{c.name}</span>
          <span class="text-sm font-bold font-mono text-[#6affd4] flex-shrink-0">
            {formatMoney(c.amount, currency)}
          </span>
        </div>
        <div class="text-[11px] text-sk-text3 flex items-center gap-1.5 mt-0.5">
          <span>{formatActivityTime(c.paidAt)}</span>
          {#if c.note}
            <span>·</span>
            <span class="truncate">{c.note}</span>
          {/if}
        </div>
      </div>

      {#if !readOnly}
        <button
          type="button"
          onclick={() => onDelete(c.id)}
          class="w-7 h-7 rounded-lg border border-sk flex items-center justify-center text-sk-text3 hover:text-red-400 hover:border-red-400 hover:bg-red-500/10 transition-all flex-shrink-0"
          aria-label="Hapus kontribusi {c.name}"
        >
          <Icon icon={Trash2} size={13} strokeWidth={1.75} />
        </button>
      {/if}
    </div>
  {/each}
</div>
