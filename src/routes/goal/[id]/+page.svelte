<script lang="ts">
  import { page } from '$app/state'
  import GroupHeader from '$lib/components/group/GroupHeader.svelte'
  import GoalProgress from '$lib/components/goal/GoalProgress.svelte'
  import ContributionList from '$lib/components/goal/ContributionList.svelte'
  import ContributionModal from '$lib/components/goal/ContributionModal.svelte'
  import GoalEditModal from '$lib/components/goal/GoalEditModal.svelte'
  import ParticipantModal from '$lib/components/group/ParticipantModal.svelte'
  import ClaimModal from '$lib/components/group/ClaimModal.svelte'
  import SplitShareModal from '$lib/components/split/SplitShareModal.svelte'
  import ActivityList from '$lib/components/group/ActivityList.svelte'
  import BillAnalytics from '$lib/components/analytics/BillAnalytics.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { Plus, TriangleAlert, RotateCw, UserRoundPlus, Target, Share2, Pencil } from 'lucide-svelte'
  import { toastStore } from '$lib/stores.svelte'
  import { formatMoney } from '$lib/money'
  import { ApiError, toUserMessage } from '$lib/api/client'
  import {
    addContributionApi,
    deleteContributionApi,
    getGoalBill,
    mapGoalBill,
    updateGoalBillApi,
    type GoalBillView
  } from '$lib/api/goal'
  import {
    deleteParticipantApi,
    joinGroupBill,
    upsertParticipantApi
  } from '$lib/api/group'
  import {
    clearClaim,
    getClaimedParticipant,
    getUserId,
    setClaimedParticipant
  } from '$lib/identity'
  import { getActivities, mapActivityItem } from '$lib/api/activity'
  import type { Activity } from '$lib/types'

  const publicId = $derived(page.params.id ?? '')

  // ── Server state ──
  let bill = $state<GoalBillView | null>(null)
  let activities = $state<Activity[]>([])
  let loading = $state(true)
  let loadError = $state('')

  async function load(announce = true) {
    if (!publicId) return
    if (announce) {
      loading = true
      loadError = ''
    }
    try {
      const [dto, acts] = await Promise.all([
        getGoalBill(publicId),
        getActivities(publicId, 20, 'goal-bills').catch(() => [])
      ])
      bill = mapGoalBill(dto)
      activities = acts.map((a) => mapActivityItem(a, dto.currency))
      if (announce) loadError = ''
    } catch (e) {
      const msg = e instanceof ApiError && e.status === 404 ? 'Patungan tidak ditemukan.' : toUserMessage(e)
      if (announce) {
        loadError = msg
        bill = null
      } else {
        toastStore.show(msg)
      }
    } finally {
      if (announce) loading = false
    }
  }

  $effect(() => {
    void publicId
    claimDismissed = false
    void load()
  })

  // ── Local UI state ──
  let showContributionModal = $state(false)
  let showEditModal = $state(false)
  let showParticipantModal = $state(false)
  let showClaimModal = $state(false)
  let showShareModal = $state(false)
  let claimDismissed = $state(false)
  // Reaktivitas klaim: localStorage tidak reaktif -> version counter.
  let identityRev = $state(0)

  const participants = $derived(bill?.participants ?? [])
  const contributions = $derived(bill?.contributions ?? [])
  const target = $derived(bill?.targetAmount ?? 0)
  const collected = $derived(bill?.totalCollected ?? 0)
  const remaining = $derived(bill?.remaining ?? 0)
  const percent = $derived(target > 0 ? Math.min(100, Math.round((collected / target) * 100)) : 0)
  const readOnly = $derived(bill?.readOnly ?? false)
  const premium = $derived(bill?.plan === 'premium')
  const maxParticipants = $derived(bill?.limits.maxParticipants ?? 0)
  const participantLimitReached = $derived(
    maxParticipants > 0 && participants.length >= maxParticipants
  )
  const isExpired = $derived(readOnly)
  const canExport = $derived(premium || (bill?.viewerIsPremium ?? false))

  const claimedId = $derived.by(() => {
    void identityRev
    return getClaimedParticipant(publicId)
  })
  const claimedName = $derived(participants.find((p) => p.id === claimedId)?.name)
  const claimedParticipant = $derived(participants.find((p) => p.id === claimedId))
  const isOwner = $derived(claimedParticipant?.isOwner ?? false)
  const shareUrl = $derived(typeof window !== 'undefined' ? window.location.href : '')

  // Auto-buka claim: ada peserta + belum klaim + belum di-dismiss + belum expired.
  $effect(() => {
    if (
      !loading &&
      bill &&
      !isExpired &&
      participants.length > 0 &&
      claimedId == null &&
      !claimDismissed
    ) {
      showClaimModal = true
    }
  })

  function openParticipants() {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    showParticipantModal = true
  }

  async function handleAddContribution(participantId: number, amount: number, note: string) {
    if (!bill) return
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis')
      return
    }
    try {
      await addContributionApi(
        publicId,
        {
          participantId,
          amount,
          currency: bill.currency,
          ...(note ? { note } : {})
        },
        claimedId ?? undefined
      )
      showContributionModal = false
      await load(false)
      toastStore.show('✓ Kontribusi tercatat')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleDeleteContribution(id: number) {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis')
      return
    }
    if (typeof window !== 'undefined' && !window.confirm('Hapus kontribusi ini?')) return
    try {
      await deleteContributionApi(publicId, id, claimedId ?? undefined)
      await load(false)
      toastStore.show('✓ Kontribusi dihapus')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleUpdateGoal(title: string, target: number, description: string) {
    if (!bill) return
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis')
      return
    }
    try {
      await updateGoalBillApi(
        publicId,
        { title, targetAmount: target, description },
        bill.currency,
        claimedId ?? undefined
      )
      showEditModal = false
      await load(false)
      toastStore.show('✓ Patungan diperbarui')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleAddParticipant(name: string) {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    try {
      await upsertParticipantApi(publicId, { name, is_owner: false }, claimedId ?? undefined)
      await load(false)
      toastStore.show(`✓ ${name} ditambahkan`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleRemoveParticipant(id: number) {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    const p = participants.find((x) => x.id === id)
    try {
      await deleteParticipantApi(publicId, id, claimedId ?? undefined)
      if (claimedId === id) {
        clearClaim(publicId)
        identityRev++
      }
      await load(false)
      if (p) toastStore.show(`${p.name} dihapus`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleLeaveBill() {
    if (!claimedId) return
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis')
      return
    }
    if (typeof window !== 'undefined' && !window.confirm('Keluar dari patungan ini?')) return
    try {
      await deleteParticipantApi(publicId, claimedId, claimedId)
      clearClaim(publicId)
      claimDismissed = true
      identityRev++
      await load(false)
      toastStore.show('✓ Kamu keluar dari patungan')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  // ── Claim flow ──
  async function handleClaim(id: number) {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    const p = participants.find((x) => x.id === id)
    const uid = getUserId() ?? undefined
    if (uid != null) {
      try {
        await upsertParticipantApi(publicId, { id, name: p?.name ?? '', user_id: uid }, claimedId ?? undefined)
      } catch {
        // lanjut lokal; dashboard menyusul setelah link berhasil
      }
    }
    setClaimedParticipant(publicId, id)
    identityRev++
    showClaimModal = false
    toastStore.show(`✓ Kamu masuk sebagai ${p?.name ?? ''}`)
  }

  async function handleJoinClaim(name: string) {
    if (isExpired) {
      toastStore.show('Masa aktif patungan sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    const clean = name.trim()
    if (!clean) return
    const existing = participants.find((p) => p.name.toLowerCase() === clean.toLowerCase())
    if (existing) {
      await handleClaim(existing.id)
      return
    }
    try {
      await joinGroupBill(publicId, clean, getUserId() ?? undefined)
      await load(false)
      const fresh = (bill?.participants ?? []).find((p) => p.name === clean)
      if (fresh) setClaimedParticipant(publicId, fresh.id)
      identityRev++
      showClaimModal = false
      toastStore.show(`✓ Kamu gabung sebagai ${clean}`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }
</script>

<svelte:head>
  <title>SplitKita — {bill?.name ?? 'Patungan'}</title>
</svelte:head>

<div class="min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom))]">
  {#if loading}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-sk-text2">
      <Icon icon={RotateCw} size={22} class="animate-spin" />
      <p class="text-sm">Memuat patungan…</p>
    </div>
  {:else if loadError || !bill}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-center">
      <Icon icon={TriangleAlert} size={28} class="text-[#fbbf24]" />
      <p class="text-sm font-semibold">{loadError || 'Patungan tidak ditemukan.'}</p>
      <p class="text-xs text-sk-text2">Pastikan link benar dan backend jalan.</p>
      <button type="button" onclick={() => load()} class="sk-btn-ghost px-5 py-2.5 text-sm">Coba lagi</button>
      <a href="/dashboard" class="text-xs text-sk-text2">← Kembali ke dashboard</a>
    </div>
  {:else}
    {#if isExpired}
      <div
        class="mx-5 mt-5 px-3.5 py-2.5 rounded-sk-sm bg-yellow-500/6 border border-yellow-500/20 text-xs text-sk-text2 flex items-center gap-2"
      >
        <Icon icon={TriangleAlert} size={14} class="flex-shrink-0" />
        <span class="flex-1">Masa aktif patungan ini sudah habis. Data bisa dilihat, tapi tidak bisa diubah.</span>
        <a href="/upgrade" class="text-xs font-bold text-[#7c6aff] flex-shrink-0 no-underline">
          Upgrade
        </a>
      </div>
    {/if}

    <GroupHeader
      {participants}
      activeId={0}
      onSelect={() => {}}
      onAddClick={openParticipants}
      title={bill.name}
      titleIcon={Target}
      code={publicId.toUpperCase()}
      itemCount={contributions.length}
      unitLabel="kontribusi"
      readOnly={isExpired}
    />

    {#if !isExpired && claimedId == null}
      <div class="mx-5 mb-4 px-3.5 py-2.5 rounded-sk-sm border border-dashed border-[rgba(124,106,255,0.30)] flex items-center gap-2.5 no-print">
        <Icon icon={UserRoundPlus} size={15} class="text-[#7c6aff] flex-shrink-0" />
        <span class="flex-1 text-xs text-sk-text2">Kamu belum terdaftar di patungan ini.</span>
        <button
          type="button"
          onclick={() => (showClaimModal = true)}
          class="text-xs font-bold text-[#7c6aff] flex-shrink-0"
        >
          Klaim / Gabung
        </button>
      </div>
    {:else if claimedName}
      <div class="mx-5 mb-4 flex items-center justify-between gap-2 text-[11px] text-sk-text3 no-print">
        <span>Masuk sebagai <strong class="text-sk-text2">{claimedName}</strong></span>
        {#if !isOwner && !isExpired}
          <button
            type="button"
            onclick={handleLeaveBill}
            class="font-bold text-sk-text3 hover:text-red-400 flex-shrink-0"
          >
            Keluar
          </button>
        {/if}
      </div>
    {/if}

    {#if !premium && maxParticipants > 0}
      <div class="mx-5 mb-4 flex items-center gap-2 text-[11px] font-mono text-sk-text2 no-print">
        <span class="px-2 py-1 rounded-sk-pill border border-sk bg-sk-surface2">
          Peserta {participants.length}/{maxParticipants}
        </span>
        <a href="/upgrade" class="ml-auto text-[#7c6aff] font-bold no-underline">Pro →</a>
      </div>
    {/if}

    <GoalProgress
      {target}
      {collected}
      {remaining}
      {percent}
      description={bill.description}
      currency={bill.currency}
    />

    {#if isOwner && !isExpired}
      <div class="px-5 mb-5 no-print">
        <button
          type="button"
          onclick={() => (showEditModal = true)}
          class="sk-btn-ghost text-xs px-3.5 py-2 gap-1.5"
        >
          <Icon icon={Pencil} size={13} /> Edit Patungan
        </button>
      </div>
    {/if}

    <!-- ── KONTRIBUSI ── -->
    <div class="px-5 mb-7 animate-fade-up animate-fade-up-2">
      <div class="flex items-center justify-between mb-3.5">
        <span class="sk-section-title">Kontribusi</span>
        <button
          type="button"
          onclick={() => (showContributionModal = true)}
          disabled={isExpired}
          class="w-7 h-7 rounded-lg bg-[#7c6aff] hover:bg-[rgba(124,106,255,0.85)] text-white flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-[0_2px_8px_rgba(124,106,255,0.35)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
          aria-label="Tambah kontribusi"
        >
          <Icon icon={Plus} size={16} strokeWidth={2.5} />
        </button>
      </div>

      {#if contributions.length === 0}
        <p class="text-xs text-sk-text3 text-center py-6">Belum ada kontribusi. Jadilah yang pertama.</p>
      {:else}
        <ContributionList
          {contributions}
          {participants}
          currency={bill.currency}
          readOnly={isExpired || !isOwner}
          onDelete={handleDeleteContribution}
        />
      {/if}
    </div>

    <BillAnalytics
      kind="goal"
      currency={bill.currency}
      canView={canExport}
      {participants}
      {contributions}
    />

    {#if activities.length > 0}
      <ActivityList {activities} />
    {:else}
      <div class="px-5 mb-7 animate-fade-up animate-fade-up-4">
        <div class="sk-section-title mb-3.5">Log Aktivitas</div>
        <p class="text-xs text-sk-text3 text-center py-4">Belum ada aktivitas.</p>
      </div>
    {/if}
  {/if}
</div>

<!-- ── FIXED BOTTOM BAR ── -->
{#if !loading && bill}
  <div
    class="fixed inset-x-0 bottom-0 mx-auto w-full max-w-[420px] md:max-w-[560px] lg:max-w-[680px] z-40 border-t border-sk backdrop-blur-xl px-5 pt-3.5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] bg-sk-bg/93 no-print"
  >
    <div class="flex items-center gap-3">
      <div class="flex-1">
        <div class="text-[10px] font-mono text-sk-text2 mb-0.5">Terkumpul</div>
        <div class="text-xl font-extrabold font-mono text-[#6affd4]">
          {formatMoney(collected, bill.currency)}
        </div>
      </div>
      <button type="button" onclick={() => (showShareModal = true)} class="sk-btn-primary px-5 py-3 gap-2">
        <Icon icon={Share2} size={15} strokeWidth={2} />
        Bagikan
      </button>
    </div>
  </div>
{/if}

{#if showEditModal && bill}
  <GoalEditModal
    title={bill.name}
    target={bill.targetAmount}
    description={bill.description}
    currency={bill.currency}
    onClose={() => (showEditModal = false)}
    onSubmit={handleUpdateGoal}
  />
{/if}

{#if showContributionModal && !isExpired && bill}
  <ContributionModal
    participants={bill.participants}
    currency={bill.currency}
    defaultParticipantId={claimedId}
    onClose={() => (showContributionModal = false)}
    onSubmit={handleAddContribution}
  />
{/if}

{#if showParticipantModal && !isExpired && bill}
  <ParticipantModal
    {participants}
    onClose={() => (showParticipantModal = false)}
    onAdd={(name) => handleAddParticipant(name)}
    onRemove={handleRemoveParticipant}
    canRemove={isOwner}
    onDone={() => {
      showParticipantModal = false
      toastStore.show('✓ Anggota tersimpan')
    }}
  />
{/if}

{#if showClaimModal && !isExpired && bill}
  <ClaimModal
    {participants}
    onClaim={handleClaim}
    onJoin={handleJoinClaim}
    onClose={() => {
      claimDismissed = true
      showClaimModal = false
    }}
  />
{/if}

{#if showShareModal && bill}
  <SplitShareModal
    title={bill.name}
    itemCount={contributions.length}
    unitLabel="kontribusi"
    memberCount={participants.length}
    total={collected}
    target={target}
    currency={bill.currency}
    {shareUrl}
    publicId={publicId}
    canExport={canExport}
    onUpgrade={() => (window.location.href = '/upgrade')}
    onClose={() => (showShareModal = false)}
  />
{/if}
