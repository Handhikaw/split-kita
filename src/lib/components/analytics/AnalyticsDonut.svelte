<script lang="ts">
  import { formatMoney } from '$lib/money'

  interface Item {
    label: string
    value: number
    color?: string
  }

  interface Props {
    items: Item[]
    currency?: string
    emptyText?: string
  }

  let { items, currency = 'IDR', emptyText = 'Belum ada data.' }: Props = $props()

  const PALETTE = ['#7c6aff', '#6affd4', '#ff6a8e', '#fbbf24', '#38bdf8', '#a78bfa', '#4ade80', '#fb7185']
  const R = 48
  const CIRC = 2 * Math.PI * R

  const positive = $derived(items.filter((i) => i.value > 0))
  const total = $derived(positive.reduce((s, i) => s + i.value, 0))

  const segments = $derived.by(() => {
    let offset = 0
    return positive.map((item, i) => {
      const len = total > 0 ? (item.value / total) * CIRC : 0
      const seg = {
        ...item,
        color: item.color ?? PALETTE[i % PALETTE.length],
        len,
        offset
      }
      offset += len
      return seg
    })
  })
</script>

{#if positive.length === 0 || total <= 0}
  <p class="text-xs text-sk-text3 text-center py-4">{emptyText}</p>
{:else}
  <div class="flex items-center gap-5">
    <div class="relative w-[120px] h-[120px] flex-shrink-0">
      <svg viewBox="0 0 120 120" class="w-full h-full" role="img" aria-label="Diagram komposisi">
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--sk-surface2)" stroke-width="16" />
        {#each segments as seg (seg.label)}
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke={seg.color}
            stroke-width="16"
            stroke-dasharray="{seg.len} {CIRC - seg.len}"
            stroke-dashoffset={-seg.offset}
            transform="rotate(-90 60 60)"
          />
        {/each}
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="text-[9px] text-sk-text3 font-mono uppercase">Total</span>
        <span class="text-[11px] font-bold font-mono">{formatMoney(total, currency)}</span>
      </div>
    </div>

    <div class="flex-1 min-w-0 flex flex-col gap-2">
      {#each segments as seg (seg.label)}
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background:{seg.color}"></span>
          <span class="text-[11px] text-sk-text2 truncate flex-1">{seg.label}</span>
          <span class="text-[11px] font-bold font-mono flex-shrink-0">
            {total > 0 ? Math.round((seg.value / total) * 100) : 0}%
          </span>
        </div>
      {/each}
    </div>
  </div>
{/if}
