<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte'
  import { formatMoney } from '$lib/money'
  import { Lock, Sparkles } from 'lucide-svelte'
  import AnalyticsDonut from './AnalyticsDonut.svelte'
  import AnalyticsBarList from './AnalyticsBarList.svelte'
  import AnalyticsTrend from './AnalyticsTrend.svelte'
  import type { Expense, Participant } from '$lib/types'

  interface SplitItemPoint {
    name: string
    subtotal: number
  }

  interface ContributionPoint {
    name: string
    amount: number
    paidAt: string
  }

  interface Props {
    kind: 'split' | 'group' | 'goal'
    currency?: string
    canView: boolean
    participants: Participant[]
    expenses?: Expense[]
    splitItems?: SplitItemPoint[]
    owedById?: Record<number, number>
    contributions?: ContributionPoint[]
  }

  let {
    kind,
    currency = 'IDR',
    canView,
    participants,
    expenses = [],
    splitItems = [],
    owedById = {},
    contributions = []
  }: Props = $props()

  function dayKey(iso: string): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  function dayLabel(key: string): string {
    const parts = key.split('-')
    if (parts.length !== 3) return key
    return `${Number(parts[2])}/${Number(parts[1])}`
  }

  function sumByDay(rows: { iso: string; amount: number }[]) {
    const map = new Map<string, number>()
    for (const row of rows) {
      const key = dayKey(row.iso)
      if (!key) continue
      map.set(key, (map.get(key) ?? 0) + row.amount)
    }
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([key, value]) => ({ label: dayLabel(key), value }))
  }

  const total = $derived.by(() => {
    if (kind === 'group') return expenses.reduce((s, e) => s + e.amount, 0)
    if (kind === 'split') return splitItems.reduce((s, i) => s + i.subtotal, 0)
    return contributions.reduce((s, c) => s + c.amount, 0)
  })

  const txCount = $derived(
    kind === 'group' ? expenses.length : kind === 'split' ? splitItems.length : contributions.length
  )

  const avg = $derived(txCount > 0 ? Math.round(total / txCount) : 0)

  const categoryItems = $derived.by(() => {
    if (kind === 'group') {
      const map = new Map<string, number>()
      for (const e of expenses) {
        const label = e.category || 'Lainnya'
        map.set(label, (map.get(label) ?? 0) + e.amount)
      }
      return [...map.entries()].map(([label, value]) => ({ label, value }))
    }
    if (kind === 'split') {
      return splitItems.map((i) => ({ label: i.name, value: i.subtotal }))
    }
    return participants.map((p) => ({
      label: p.name,
      value: p.totalContributed ?? 0
    }))
  })

  const participantItems = $derived.by(() => {
    if (kind === 'goal') return []
    return participants.map((p) => {
      const value =
        kind === 'group' ? (p.netBalance ?? 0) : (owedById[p.id] ?? p.totalOwed ?? 0)
      return {
        label: p.name,
        value,
        color: value < 0 ? '#ff6a8e' : kind === 'split' ? '#fbbf24' : '#6affd4'
      }
    })
  })

  const trendPoints = $derived.by(() => {
    if (kind === 'group') {
      return sumByDay(
        expenses
          .filter((e) => e.date || e.createdAt)
          .map((e) => ({ iso: (e.date || e.createdAt) as string, amount: e.amount }))
      )
    }
    if (kind === 'goal') {
      return sumByDay(contributions.map((c) => ({ iso: c.paidAt, amount: c.amount })))
    }
    return []
  })

  const categoryTitle = $derived(
    kind === 'group' ? 'Per kategori' : kind === 'split' ? 'Per item' : 'Per peserta'
  )
  const participantTitle = $derived(
    kind === 'group' ? 'Net per peserta' : 'Utang per peserta'
  )
  const countLabel = $derived(
    kind === 'group' ? 'Transaksi' : kind === 'split' ? 'Item' : 'Kontribusi'
  )
  const avgLabel = $derived(kind === 'group' || kind === 'goal' ? 'Rata-rata' : 'Rata-rata/item')
</script>

<div class="px-5 mb-7 animate-fade-up animate-fade-up-3">
  <div class="flex items-center justify-between mb-3.5">
    <span class="sk-section-title">Analitik</span>
    {#if canView}
      <span class="sk-tag sk-tag-violet text-[10px]"><Icon icon={Sparkles} size={10} /> PRO</span>
    {/if}
  </div>

  {#if !canView}
    <a
      href="/upgrade"
      class="sk-card flex items-center gap-3 p-4 no-underline"
    >
      <div class="w-10 h-10 rounded-xl flex items-center justify-center bg-[rgba(124,106,255,0.12)] text-[#7c6aff] flex-shrink-0">
        <Icon icon={Lock} size={18} />
      </div>
      <div class="flex-1">
        <div class="text-sm font-bold">Analitik khusus Premium</div>
        <div class="text-xs text-sk-text2">Lihat grafik kategori, peserta, dan tren harian.</div>
      </div>
      <span class="text-xs font-bold text-[#7c6aff] flex-shrink-0">Pro →</span>
    </a>
  {:else}
    <div class="grid grid-cols-3 gap-2 mb-3">
      <div class="sk-card p-3">
        <div class="text-[11px] font-mono text-sk-text2 mb-1">TOTAL</div>
        <div class="text-sm font-bold font-mono truncate">{formatMoney(total, currency)}</div>
      </div>
      <div class="sk-card p-3">
        <div class="text-[11px] font-mono text-sk-text2 mb-1">{countLabel.toUpperCase()}</div>
        <div class="text-sm font-bold font-mono">{txCount}</div>
      </div>
      <div class="sk-card p-3">
        <div class="text-[11px] font-mono text-sk-text2 mb-1">{avgLabel.toUpperCase()}</div>
        <div class="text-sm font-bold font-mono truncate">{formatMoney(avg, currency)}</div>
      </div>
    </div>

    <div class="sk-card p-4 mb-3">
      <div class="text-xs font-semibold mb-3">{categoryTitle}</div>
      <AnalyticsDonut items={categoryItems} {currency} />
    </div>

    {#if participantItems.length > 0}
      <div class="sk-card p-4 mb-3">
        <div class="text-xs font-semibold mb-3">{participantTitle}</div>
        <AnalyticsBarList items={participantItems} {currency} />
      </div>
    {/if}

    {#if trendPoints.length > 0}
      <div class="sk-card p-4">
        <div class="text-xs font-semibold mb-3">
          {kind === 'goal' ? 'Kontribusi harian' : 'Pengeluaran harian'}
        </div>
        <AnalyticsTrend points={trendPoints} {currency} />
      </div>
    {/if}
  {/if}
</div>
