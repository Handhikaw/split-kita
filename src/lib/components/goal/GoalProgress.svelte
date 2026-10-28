<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte'
  import { formatMoney } from '$lib/money'
  import { Target, TrendingUp } from 'lucide-svelte'

  interface Props {
    /** Minor-int. */
    target: number
    collected: number
    remaining: number
    /** 0..100 (sudah di-clamp). */
    percent: number
    description?: string | null
    currency?: string
  }

  let { target, collected, remaining, percent, description = null, currency = 'IDR' }: Props =
    $props()

  const overTarget = $derived(collected > target)
</script>

<div
  class="mx-5 mb-7 rounded-sk p-5 relative overflow-hidden border border-[rgba(255,106,142,0.3)] animate-fade-up animate-fade-up-1"
  style="background:linear-gradient(135deg,rgba(255,106,142,0.14),rgba(124,106,255,0.08))"
>
  <div
    class="absolute -top-10 -right-10 w-32 h-32 rounded-full pointer-events-none"
    style="background:radial-gradient(circle,rgba(255,106,142,0.22) 0%,transparent 70%)"
  ></div>

  <div class="flex items-center gap-1.5 text-[11px] font-semibold font-mono uppercase tracking-widest text-sk-text2 mb-1.5">
    <Icon icon={Target} size={13} /> Terkumpul
  </div>
  <div class="text-[32px] font-bold tracking-tight font-mono">
    {formatMoney(collected, currency)}
  </div>
  <div class="text-xs text-sk-text2 mt-0.5">
    dari target <strong class="text-sk-text">{formatMoney(target, currency)}</strong>
  </div>

  <div class="mt-4">
    <div class="h-2.5 rounded-full overflow-hidden bg-black/15">
      <div
        class="h-full rounded-full transition-all duration-500"
        style="width:{percent}%;background:linear-gradient(90deg,#ff6a8e,#7c6aff)"
      ></div>
    </div>
    <div class="flex justify-between mt-1.5 text-[11px] text-sk-text2 font-mono">
      <span>{percent}% tercapai</span>
      {#if overTarget}
        <span class="text-[#6affd4] font-bold">Target terlampaui</span>
      {:else}
        <span>sisa {formatMoney(remaining, currency)}</span>
      {/if}
    </div>
  </div>

  {#if description}
    <div class="mt-4 pt-3.5 border-t border-sk text-xs text-sk-text2 leading-relaxed flex items-start gap-2">
      <Icon icon={TrendingUp} size={13} class="text-[#ff6a8e] flex-shrink-0 mt-px" />
      <span>{description}</span>
    </div>
  {/if}
</div>
