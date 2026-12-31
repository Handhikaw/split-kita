<script lang="ts">
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { ReceiptText, Users, Target, Plus, ChevronRight, RotateCw, Wallet, LogOut, UserRound, Settings, Trash2, Unlink, LoaderCircle } from 'lucide-svelte'
  import { toastStore } from '$lib/stores.svelte'
  import { formatMoney, parseBackendAmount } from '$lib/money'
  import { formatActivityTime } from '$lib/time'
  import { ApiError, toUserMessage } from '$lib/api/client'
  import { deleteBill, getMyBills, type MyBillDto } from '$lib/api/bills'
  import {
    clearClaim,
    ensureAuth,
    fetchMe,
    getAccessToken,
    getProfile,
    logout,
    type UserProfile
  } from '$lib/identity'

  let bills = $state<MyBillDto[]>([])
  let loading = $state(true)
  let loadError = $state('')
  let profile = $state<UserProfile | null>(null)
  let activeKind = $state<'all' | 'split' | 'group' | 'goal'>('all')
  let deleteTarget = $state<MyBillDto | null>(null)
  let deleting = $state(false)

  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    const target = deleteTarget
    deleting = true
    try {
      const res = await deleteBill(target.public_id)
      bills = bills.filter((b) => b.public_id !== target.public_id)
      clearClaim(target.public_id)
      deleteTarget = null
      toastStore.show(
        res.action === 'unbound' ? '✓ Tagihan dilepas dari akunmu' : '✓ Tagihan dihapus'
      )
    } catch (e) {
      toastStore.show(toUserMessage(e))
    } finally {
      deleting = false
    }
  }

  const KIND_TABS = [
    { id: 'all', label: 'Semua' },
    { id: 'split', label: 'Split' },
    { id: 'group', label: 'Group' },
    { id: 'goal', label: 'Patungan' }
  ] as const

  async function loadProfile() {
    profile = getProfile()
    const fresh = await fetchMe()
    if (fresh) profile = fresh
  }

  function handleLogout() {
    logout()
    profile = null
    toastStore.show('Berhasil keluar')
    goto('/', { replaceState: true })
  }

  async function load() {
    loading = true
    loadError = ''
    try {
      // Guard: tanpa identitas (backend mati/token gagal) -> landing.
      const token = await ensureAuth()
      if (!token && !getAccessToken()) {
        toastStore.show('Masuk dulu untuk buka dashboard')
        goto('/', { replaceState: true })
        return
      }
      bills = await getMyBills()
    } catch (e) {
      loadError = e instanceof ApiError && e.status === 401 ? 'Sesi berakhir. Muat ulang.' : toUserMessage(e)
      bills = []
    } finally {
      loading = false
    }
  }

  onMount(() => {
    const kind = page.url.searchParams.get('kind')
    if (kind === 'split' || kind === 'group' || kind === 'goal') {
      activeKind = kind
    }
    void load()
    void loadProfile()
  })

  const activeBills = $derived(bills.filter((b) => b.status === 'ACTIVE'))
  const visibleBills = $derived(
    activeKind === 'all' ? bills : bills.filter((b) => b.kind === activeKind)
  )

  /** Net per currency (campur currency tidak dijumlah — tidak jujur). */
  const nets = $derived(
    bills.reduce<Record<string, number>>((acc, b) => {
      if (b.my_net == null) return acc
      acc[b.currency] = (acc[b.currency] ?? 0) + parseBackendAmount(b.my_net, b.currency)
      return acc
    }, {})
  )
  const owed = $derived(
    Object.entries(nets)
      .filter(([, n]) => n < 0)
      .map(([c, n]) => formatMoney(n, c))
  )
  const receivable = $derived(
    Object.entries(nets)
      .filter(([, n]) => n > 0)
      .map(([c, n]) => formatMoney(n, c))
  )

  function hrefOf(b: MyBillDto): string {
    if (b.kind === 'split') return `/split/${b.public_id}`
    if (b.kind === 'goal') return `/goal/${b.public_id}`
    return `/group/${b.public_id}`
  }

  function iconOf(b: MyBillDto) {
    if (b.kind === 'split') return ReceiptText
    if (b.kind === 'goal') return Target
    return Users
  }

  function netOf(b: MyBillDto): number | null {
    return b.my_net == null ? null : parseBackendAmount(b.my_net, b.currency)
  }
</script>

<svelte:head>
  <title>SplitKita — Dashboard</title>
</svelte:head>

<div class="min-h-dvh pb-28">
  <!-- Header -->
  <header class="px-5 pt-12 pb-0 flex items-center justify-between">
    <div class="text-[17px] font-extrabold tracking-tight">
      Split<span class="text-[#7c6aff]">Kita</span>
      <span class="text-sk-text3 font-mono font-normal text-xs ml-1.5">dashboard</span>
    </div>
    <div class="flex items-center gap-2">
      <a
        href="/settings"
        class="w-9 h-9 rounded-sk-sm border border-sk flex items-center justify-center text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all no-underline"
        aria-label="Pengaturan"
      >
        <Icon icon={Settings} size={17} />
      </a>
      <ThemeToggle />
      <a href="/create" class="sk-btn-primary text-xs px-4 py-2" aria-label="Buat tagihan baru">
        <Icon icon={Plus} size={14} strokeWidth={2.5} />
      </a>
    </div>
  </header>

  <div class="px-5 pt-5 animate-fade-up animate-fade-up-1">
    {#if profile?.provider === 'google'}
      <div class="sk-card p-3.5 flex items-center gap-3">
        {#if profile.image}
          <img
            src={profile.image}
            alt=""
            class="w-9 h-9 rounded-full object-cover flex-shrink-0 border border-sk"
            referrerpolicy="no-referrer"
          />
        {:else}
          <div class="w-9 h-9 rounded-full flex items-center justify-center bg-[#7c6aff] text-white text-sm font-bold flex-shrink-0">
            {profile.name?.[0]?.toUpperCase() ?? 'U'}
          </div>
        {/if}
        <div class="flex-1 min-w-0">
          <div class="text-sm font-bold truncate">{profile.name || 'Pengguna'}</div>
          <div class="text-xs text-sk-text2 truncate">{profile.email}</div>
        </div>
        <span class="sk-tag {profile.is_premium ? 'sk-tag-violet' : 'sk-tag-teal'}">
          {profile.is_premium ? 'PRO' : 'Free'}
        </span>
        <button
          type="button"
          onclick={handleLogout}
          class="w-8 h-8 rounded-lg border border-sk flex items-center justify-center text-sk-text3 hover:text-red-400 hover:border-red-400 transition-all flex-shrink-0"
          aria-label="Keluar"
        >
          <Icon icon={LogOut} size={14} />
        </button>
      </div>
    {:else}
      <a href="/login" class="sk-card sk-card-hover p-3.5 flex items-center gap-3 no-underline">
        <div class="w-9 h-9 rounded-full flex items-center justify-center bg-sk-surface2 text-sk-text2 flex-shrink-0">
          <Icon icon={UserRound} size={16} />
        </div>
        <div class="flex-1 min-w-0">
          <div class="text-sm font-bold">Mode tamu</div>
          <div class="text-xs text-sk-text2 truncate">Masuk dengan Google agar data lintas device</div>
        </div>
        <span class="text-xs font-bold text-[#7c6aff] flex-shrink-0">Masuk →</span>
      </a>
    {/if}
  </div>

  {#if loading}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-sk-text2">
      <Icon icon={RotateCw} size={22} class="animate-spin" />
      <p class="text-sm">Memuat dashboard…</p>
    </div>
  {:else if loadError}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-center">
      <p class="text-sm font-semibold">{loadError}</p>
      <button type="button" onclick={load} class="sk-btn-ghost px-5 py-2.5 text-sm">Coba lagi</button>
    </div>
  {:else}
    <!-- ── SUMMARY ── -->
    <div class="px-5 pt-6 pb-2 animate-fade-up animate-fade-up-1">
      <div class="grid grid-cols-2 md:grid-cols-3 gap-2.5">
        <div class="sk-card p-4">
          <div class="flex items-center gap-1.5 text-xs font-mono text-sk-text2 mb-1.5">
            <Icon icon={Wallet} size={13} /> BILL AKTIF
          </div>
          <div class="text-2xl font-extrabold font-mono">{activeBills.length}</div>
          <div class="text-xs text-sk-text3">dari {bills.length} total</div>
        </div>
        <div class="sk-card p-4">
          <div class="text-xs font-mono text-sk-text2 mb-1.5">UTANG SAYA</div>
          <div class="text-2xl font-extrabold font-mono text-[#ff6a8e]">
            {owed.length > 0 ? owed[0] : formatMoney(0, 'IDR')}
          </div>
          {#if owed.length > 1}
            <div class="text-xs text-sk-text3">+{owed.length - 1} currency lain</div>
          {:else}
            <div class="text-xs text-sk-text3">yang harus dibayar</div>
          {/if}
        </div>
        <div class="sk-card p-4 col-span-2 md:col-span-1 flex items-center justify-between md:flex-col md:items-start md:gap-3">
          <div>
            <div class="text-xs font-mono text-sk-text2 mb-1.5">PIUTANG SAYA</div>
            <div class="text-2xl font-extrabold font-mono text-[#4ade80]">
              {receivable.length > 0 ? receivable[0] : formatMoney(0, 'IDR')}
            </div>
            <div class="text-xs text-sk-text3">yang akan diterima</div>
          </div>
          <a href="/create" class="sk-btn-gradient text-xs px-4 py-2.5 no-underline">
            <Icon icon={Plus} size={14} strokeWidth={2.5} /> Buat Baru
          </a>
        </div>
      </div>
    </div>

    <!-- ── RECENT ── -->
    <div class="px-5 pt-4 animate-fade-up animate-fade-up-2">
      <span class="sk-section-title">Terakhir Aktif</span>

      <div class="flex gap-1.5 overflow-x-auto scrollbar-none mt-3">
        {#each KIND_TABS as tab}
          <button
            type="button"
            onclick={() => (activeKind = tab.id)}
            class="flex-shrink-0 px-3.5 py-1.5 rounded-sk-pill text-xs font-semibold border transition-all duration-200"
            class:bg-[#7c6aff]={activeKind === tab.id}
            class:border-[#7c6aff]={activeKind === tab.id}
            class:text-white={activeKind === tab.id}
            class:border-sk={activeKind !== tab.id}
            class:text-sk-text2={activeKind !== tab.id}
            class:bg-sk-surface={activeKind !== tab.id}
          >
            {tab.label}
          </button>
        {/each}
      </div>

      {#if visibleBills.length === 0}
        <div class="sk-card p-6 mt-3 text-center">
          <p class="text-sm font-semibold mb-1">
            {bills.length === 0 ? 'Belum ada bill' : 'Tidak ada bill di kategori ini'}
          </p>
          <p class="text-xs text-sk-text2 mb-4">
            {bills.length === 0
              ? 'Buat tagihan pertama atau buka link dari teman.'
              : 'Coba pilih tab lain atau buat tagihan baru.'}
          </p>
          <a href="/create" class="sk-btn-primary text-xs px-4 py-2.5 no-underline inline-flex">+ Buat Tagihan</a>
        </div>
      {:else}
        <div class="flex flex-col gap-2.5 mt-3">
          {#each visibleBills as b (b.public_id)}
            {@const net = netOf(b)}
            {@const goalTarget =
              b.kind === 'goal' && b.target_amount != null
                ? parseBackendAmount(b.target_amount, b.currency)
                : null}
            {@const goalCollected =
              b.kind === 'goal' && b.collected_amount != null
                ? parseBackendAmount(b.collected_amount, b.currency)
                : null}
            {@const goalPercent =
              goalTarget != null && goalTarget > 0 && goalCollected != null
                ? Math.min(100, Math.round((goalCollected / goalTarget) * 100))
                : 0}
            <div class="sk-card sk-card-hover p-4 flex items-center gap-2">
              <a
                href={hrefOf(b)}
                class="flex flex-1 min-w-0 items-center gap-3 no-underline"
              >
              <div
                class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                class:bg-[rgba(124,106,255,0.12)]={b.kind === 'split'}
                class:text-[#7c6aff]={b.kind === 'split'}
                class:bg-[rgba(106,255,212,0.12)]={b.kind === 'group'}
                class:text-[#6affd4]={b.kind === 'group'}
                class:bg-[rgba(255,106,142,0.12)]={b.kind === 'goal'}
                class:text-[#ff6a8e]={b.kind === 'goal'}
              >
                <Icon icon={iconOf(b)} size={20} />
              </div>
              <div class="flex-1 min-w-0">
                <div class="font-bold text-[15px] truncate">{b.title}</div>
                {#if b.plan === 'premium' || b.read_only}
                  <div class="flex items-center gap-1 mt-1 flex-wrap">
                    {#if b.plan === 'premium'}
                      <span class="sk-tag sk-tag-violet text-[10px] px-1.5 py-0.5">PRO</span>
                    {/if}
                    {#if b.read_only}
                      <span class="sk-tag sk-tag-yellow text-[10px] px-1.5 py-0.5">Read-only</span>
                    {/if}
                  </div>
                {/if}
                <div class="text-xs font-mono text-sk-text2 mt-0.5 truncate">
                  {#if b.kind !== 'goal'}
                    {formatMoney(parseBackendAmount(b.total_amount, b.currency), b.currency)} ·
                  {/if}
                  {b.member_count} orang · {formatActivityTime(b.updated_at)}
                </div>
                {#if goalTarget != null && goalCollected != null}
                  <div class="mt-1.5 h-1.5 rounded-full bg-sk-surface2 overflow-hidden">
                    <div
                      class="h-full rounded-full"
                      style="width:{goalPercent}%;background:linear-gradient(90deg,#ff6a8e,#7c6aff)"
                    ></div>
                  </div>
                  <div class="text-[11px] font-mono text-sk-text2 mt-1 truncate">
                    {formatMoney(goalCollected, b.currency)} / {formatMoney(goalTarget, b.currency)}
                    ({goalPercent}%)
                  </div>
                {/if}
              </div>
              <div class="text-right flex-shrink-0">
                {#if net != null && net !== 0}
                  <div
                    class="text-xs font-bold font-mono"
                    class:text-[#ff6a8e]={net < 0}
                    class:text-[#4ade80]={net > 0}
                  >
                    {net > 0 ? '+' : ''}{formatMoney(net, b.currency)}
                  </div>
                {/if}
                  <Icon icon={ChevronRight} size={15} class="text-sk-text3 ml-auto mt-1" />
                </div>
              </a>

              {#if b.can_delete || b.can_unbind}
                <button
                  type="button"
                  class="w-9 h-9 flex-shrink-0 rounded-lg border border-sk flex items-center justify-center transition-all"
                  class:text-sk-text3={!b.can_delete}
                  class:hover:text-red-400={b.can_delete}
                  class:hover:border-red-400={b.can_delete}
                  class:hover:text-[#7c6aff]={!b.can_delete}
                  class:hover:border-[#7c6aff]={!b.can_delete}
                  aria-label={b.can_delete ? 'Hapus tagihan' : 'Lepas tagihan dari akun'}
                  title={b.can_delete ? 'Hapus tagihan' : 'Lepas dari akun'}
                  onclick={() => (deleteTarget = b)}
                >
                  <Icon icon={b.can_delete ? Trash2 : Unlink} size={15} />
                </button>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

{#if deleteTarget}
  <div
    class="sk-sheet-overlay"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget && !deleting) deleteTarget = null
    }}
  >
    <div
      class="sk-sheet sk-card"
      role="dialog"
      aria-modal="true"
      aria-label={deleteTarget.can_delete ? 'Hapus tagihan' : 'Lepas tagihan'}
    >
      <div class="mx-auto mt-3 h-1 w-9 rounded-full bg-sk-border"></div>

      <div class="p-5">
        <h2 class="text-base font-bold mb-2">
          {deleteTarget.can_delete ? 'Hapus tagihan?' : 'Lepas tagihan dari akun?'}
        </h2>
        <p class="text-xs text-sk-text2 leading-relaxed mb-5">
          {#if deleteTarget.can_delete}
            Tagihan <strong class="text-sk-text">{deleteTarget.title}</strong> beserta semua
            pengeluaran, peserta, dan riwayat pelunasan akan dihapus permanen. Link share jadi
            tidak bisa dibuka.
          {:else}
            Tagihan <strong class="text-sk-text">{deleteTarget.title}</strong> akan dilepas dari
            akunmu. Tagihan tetap ada untuk peserta lain; kamu tidak melihatnya di dashboard
            sampai claim ulang lewat link.
          {/if}
        </p>

        <div class="flex gap-2.5">
          <button
            type="button"
            class="sk-btn-ghost flex-1 py-3"
            disabled={deleting}
            onclick={() => (deleteTarget = null)}
          >
            Batal
          </button>
          <button
            type="button"
            class="flex-1 py-3 rounded-sk-sm font-bold text-sm text-white transition-all disabled:opacity-50"
            style="background:{deleteTarget.can_delete ? '#f87171' : '#7c6aff'}"
            disabled={deleting}
            onclick={confirmDelete}
          >
            {#if deleting}
              <Icon icon={LoaderCircle} size={14} class="inline animate-spin" />
            {:else}
              {deleteTarget.can_delete ? 'Hapus' : 'Lepas'}
            {/if}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
