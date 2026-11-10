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

  const maxAbs = $derived(Math.max(1, ...items.map((i) => Math.abs(i.value))))
</script>

{#if items.length === 0}
  <p class="text-xs text-sk-text3 text-center py-4">{emptyText}</p>
{:else}
  <div class="flex flex-col gap-3">
    {#each items as item, i (item.label + i)}
      <div>
        <div class="flex items-baseline justify-between gap-2 mb-1">
          <span class="text-xs text-sk-text2 truncate">{item.label}</span>
          <span
            class="text-xs font-bold font-mono flex-shrink-0"
            class:text-[#ff6a8e]={item.value < 0}
            class:text-[#6affd4]={item.value > 0}
            class:text-sk-text3={item.value === 0}
          >
            {formatMoney(item.value, currency)}
          </span>
        </div>
        <div class="h-2 rounded-full bg-sk-surface2 overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500"
            style="width:{Math.min(100, (Math.abs(item.value) / maxAbs) * 100)}%;background:{item.color ?? (item.value < 0 ? '#ff6a8e' : '#7c6aff')}"
          ></div>
        </div>
      </div>
    {/each}
  </div>
{/if}
