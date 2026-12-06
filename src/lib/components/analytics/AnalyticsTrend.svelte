<script lang="ts">
  import { formatMoney } from '$lib/money'

  interface Point {
    label: string
    value: number
  }

  interface Props {
    points: Point[]
    currency?: string
    emptyText?: string
  }

  let { points, currency = 'IDR', emptyText = 'Belum ada data.' }: Props = $props()

  const max = $derived(Math.max(1, ...points.map((p) => p.value)))
</script>

{#if points.length === 0}
  <p class="text-xs text-sk-text3 text-center py-4">{emptyText}</p>
{:else}
  <div class="w-full">
    <div class="flex items-end gap-1 h-28">
      {#each points as p, i (p.label + i)}
        <div class="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0">
          <div
            class="w-full rounded-t bg-gradient-to-t from-[#7c6aff] to-[#a78bfa] min-h-[2px]"
            style="height:{Math.max(2, (p.value / max) * 100)}%"
            title="{p.label}: {formatMoney(p.value, currency)}"
          ></div>
        </div>
      {/each}
    </div>
    <div class="flex gap-1 mt-1">
      {#each points as p, i (p.label + i)}
        <span class="flex-1 text-[10px] text-sk-text3 text-center truncate">{p.label}</span>
      {/each}
    </div>
  </div>
{/if}
