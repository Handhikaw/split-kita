<script lang="ts">
  import { page } from '$app/state'
  import GroupHeader from '$lib/components/group/GroupHeader.svelte'
  import SummaryCard from '$lib/components/group/SummaryCard.svelte'
  import ExpenseCard from '$lib/components/group/ExpenseCard.svelte'
  import BalanceCard from '$lib/components/group/BalanceCard.svelte'
  import SettlementHistory from '$lib/components/group/SettlementHistory.svelte'
  import SettlementPayModal from '$lib/components/group/SettlementPayModal.svelte'
  import ActivityList from '$lib/components/group/ActivityList.svelte'
  import BillAnalytics from '$lib/components/analytics/BillAnalytics.svelte'
  import ExpenseModal, { type ExpenseDraft } from '$lib/components/group/ExpenseModal.svelte'
  import ParticipantModal from '$lib/components/group/ParticipantModal.svelte'
  import ClaimModal from '$lib/components/group/ClaimModal.svelte'
  import SplitShareModal from '$lib/components/split/SplitShareModal.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { wheelX, dragX, fadeX } from '$lib/actions'
  import { Plus, Sparkles, TriangleAlert, RotateCw, UserRoundPlus, Share2, Users } from 'lucide-svelte'
  import { toastStore } from '$lib/stores.svelte'
  import { settingsStore } from '$lib/settings.svelte'
  import { formatMoney } from '$lib/money'
  import { ApiError, toUserMessage } from '$lib/api/client'
  import {
    createExpenseApi,
    createExpenseItemApi,
    deleteExpenseApi,
    deleteExpenseItemApi,
    deleteParticipantApi,
    findCategoryId,
    getExpenseCategories,
    getGroupBill,
    joinGroupBill,
    mapGroupBill,
    replaceExpensePaymentsApi,
    updateExpenseApi,
    updateExpenseItemApi,
    upsertParticipantApi,
    type ExpenseCategoryDto,
    type GroupBillView
  } from '$lib/api/group'
  import {
    clearClaim,
    getClaimedParticipant,
    getUserId,
    setClaimedParticipant
  } from '$lib/identity'
  import { getActivities, mapActivityItem } from '$lib/api/activity'
  import {
    addSettlementPaymentApi,
    deleteSettlementPaymentApi
  } from '$lib/api/settlement'
  import { DEFAULT_CATEGORY_NAMES } from '$lib/types'
  import type { Activity, Balance, Expense } from '$lib/types'

  const publicId = $derived(page.params.id ?? '')

  // ── Server state ──
  let bill = $state<GroupBillView | null>(null)
  let categoryList = $state<ExpenseCategoryDto[]>([])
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
      // Bill + kategori + aktivitas paralel. Aktivitas boleh gagal
      // (endpoint baru) tanpa menggagalkan halaman.
      const [billDto, cats, acts] = await Promise.all([
        getGroupBill(publicId),
        getExpenseCategories(getUserId()).catch(() => [] as ExpenseCategoryDto[]),
        getActivities(publicId).catch(() => [])
      ])
      bill = mapGroupBill(billDto)
      categoryList = cats
      activities = acts.map((a) => mapActivityItem(a, billDto.currency))
      if (announce) {
        loadError = ''
        activeTab = 'Semua'
      }
    } catch (e) {
      const msg = e instanceof ApiError && e.status === 404 ? 'Bill tidak ditemukan.' : toUserMessage(e)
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
  let activeParticipantId = $state(0)
  let activeTab = $state('Semua')
  // Tab filter mengikuti list backend; fallback lokal kalau fetch gagal.
  const TABS = $derived(['Semua', ...(categoryList.length > 0 ? categoryList.map((c) => c.name) : DEFAULT_CATEGORY_NAMES)])

  let showExpenseModal = $state(false)
  let showParticipantModal = $state(false)
  let showClaimModal = $state(false)
  let showShareModal = $state(false)
  let payTarget = $state<Balance | null>(null)
  let claimDismissed = $state(false)
  // Reaktivitas klaim: localStorage tidak reaktif -> version counter.
  let identityRev = $state(0)

  const expenses = $derived(bill?.expenses ?? [])
  const participants = $derived(bill?.participants ?? [])
  const totalAmount = $derived(bill?.totalAmount ?? 0)
  const perPerson = $derived(participants.length > 0 ? Math.round(totalAmount / participants.length) : 0)
  const balances = $derived(bill?.balances ?? [])
  const filteredExpenses = $derived(
    activeTab === 'Semua' ? expenses : expenses.filter((e) => e.category === activeTab)
  )
  const claimedId = $derived.by(() => {
    void identityRev
    return getClaimedParticipant(publicId)
  })
  const claimedName = $derived(participants.find((p) => p.id === claimedId)?.name)
  const isOwner = $derived(participants.find((p) => p.id === claimedId)?.isOwner ?? false)
  const shareUrl = $derived(typeof window !== 'undefined' ? window.location.href : '')
  const readOnly = $derived(bill?.readOnly ?? false)
  const premium = $derived(bill?.plan === 'premium')
  const maxParticipants = $derived(bill?.limits.maxParticipants ?? 0)
  const maxExpenses = $derived(bill?.limits.maxExpenses ?? 0)
  const participantLimitReached = $derived(
    maxParticipants > 0 && participants.length >= maxParticipants
  )
  const expenseLimitReached = $derived(maxExpenses > 0 && expenses.length >= maxExpenses)
  const canMarkPaid = $derived(premium || (bill?.viewerIsPremium ?? false))

  // Auto-buka claim: hanya kalau ada peserta + belum klaim + belum di-dismiss.
  $effect(() => {
    if (
      !loading &&
      bill &&
      !readOnly &&
      participants.length > 0 &&
      claimedId == null &&
      !claimDismissed
    ) {
      showClaimModal = true
    }
  })

  function guardWritable(): boolean {
    if (readOnly) {
      toastStore.show('Masa aktif bill sudah habis — upgrade ke Pro untuk lanjut')
      return false
    }
    return true
  }

  function openNewExpense() {
    if (!guardWritable()) return
    if (expenseLimitReached) {
      toastStore.show('Batas 15 transaksi Free tercapai — upgrade ke Pro')
      return
    }
    showExpenseModal = true
  }

  function openParticipants() {
    if (!guardWritable()) return
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    showParticipantModal = true
  }

  function toggleExpand(id: number) {
    if (!bill) return
    bill = { ...bill, expenses: bill.expenses.map((e) => (e.id === id ? { ...e, expanded: !e.expanded } : e)) }
  }

  // Item detail dirender kondisional ({#if expanded}) sehingga CSS print
  // tidak bisa memunculkannya -> expand semua saat dialog cetak dibuka,
  // kembalikan setelahnya.
  let expandedBeforePrint: number[] = []
  function handleBeforePrint() {
    if (!bill) return
    expandedBeforePrint = bill.expenses.filter((e) => e.expanded).map((e) => e.id)
    bill = { ...bill, expenses: bill.expenses.map((e) => ({ ...e, expanded: true })) }
  }
  function handleAfterPrint() {
    if (!bill) return
    const keep = new Set(expandedBeforePrint)
    bill = { ...bill, expenses: bill.expenses.map((e) => ({ ...e, expanded: keep.has(e.id) })) }
    expandedBeforePrint = []
  }

  $effect(() => {
    if (typeof window === 'undefined') return
    window.addEventListener('beforeprint', handleBeforePrint)
    window.addEventListener('afterprint', handleAfterPrint)
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint)
      window.removeEventListener('afterprint', handleAfterPrint)
    }
  })

  function markPaid(id: number) {
    if (readOnly) {
      toastStore.show('Masa aktif bill sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    const bal = balances.find((b) => b.id === id)
    if (!bal) return
    payTarget = bal
  }

  async function submitSettlement(amount: number, note: string) {
    if (!bill || !payTarget) return
    try {
      await addSettlementPaymentApi(
        publicId,
        {
          fromParticipantId: payTarget.fromId,
          toParticipantId: payTarget.toId,
          amount,
          currency: bill.currency,
          ...(note ? { note } : {})
        },
        claimedOrUndefined()
      )
      payTarget = null
      await load(false)
      toastStore.show('✓ Pembayaran dicatat')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  function remindBill(id: number) {
    const bal = balances.find((b) => b.id === id)
    if (!bal || !bill) return

    const prefs = settingsStore.value
    const nominal = prefs.reminder_include_amount
      ? formatMoney(bal.amount, bill.currency)
      : ''

    const text =
      prefs.reminder_tone === 'formal'
        ? nominal
          ? `Pengingat: ${bal.from} memiliki kewajiban ${nominal} kepada ${bal.to} pada tagihan "${bill.name}". Buka: ${shareUrl}`
          : `Pengingat: ${bal.from} memiliki kewajiban pada tagihan "${bill.name}" kepada ${bal.to}. Buka: ${shareUrl}`
        : nominal
          ? `Hai ${bal.from}, kamu punya utang ${nominal} untuk ${bal.to} di "${bill.name}". Buka: ${shareUrl}`
          : `Hai ${bal.from}, ada tagihan yang perlu kamu selesaikan untuk ${bal.to} di "${bill.name}". Buka: ${shareUrl}`

    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  function remindAll() {
    if (!bill || balances.length === 0) return

    const prefs = settingsStore.value
    const cur = bill.currency
    const lines = balances.map((b) =>
      prefs.reminder_include_amount
        ? `- ${b.from} → ${b.to}: ${formatMoney(b.amount, cur)}`
        : `- ${b.from} → ${b.to}`
    )
    const header =
      prefs.reminder_tone === 'formal'
        ? `Pengingat tagihan "${bill.name}":`
        : `Tagihan "${bill.name}":`
    const text = `${header}\n${lines.join('\n')}\n\nBuka: ${shareUrl}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  async function handleDeleteSettlement(id: number) {
    if (readOnly) {
      toastStore.show('Masa aktif bill sudah habis — upgrade ke Pro untuk lanjut')
      return
    }
    if (typeof window !== 'undefined' && !window.confirm('Hapus riwayat pelunasan ini?')) return
    try {
      await deleteSettlementPaymentApi(publicId, id, claimedOrUndefined())
      await load(false)
      toastStore.show('✓ Riwayat pelunasan dihapus')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  const claimedOrUndefined = () => claimedId ?? undefined

  // ── Mutasi: expense ──
  let editingExpense = $state<Expense | null>(null)

  function openEdit(id: number) {
    if (!guardWritable()) return
    const target = expenses.find((e) => e.id === id)
    if (!target) return
    editingExpense = target
    showExpenseModal = true
  }

  function closeExpenseModal() {
    editingExpense = null
    showExpenseModal = false
  }

  function participantIdByName(name: string): number | undefined {
    return participants.find((p) => p.name === name)?.id
  }

  /** Target peserta expense dari draft (dipakai create + edit). */
  function resolveTargetIds(draft: ExpenseDraft): number[] {
    const allIds = participants.map((p) => p.id)
    if (draft.isDetail) {
      const union = [...new Set(draft.items.flatMap((i) => i.assignees))]
      return union.length > 0 ? union : allIds
    }
    const picked = draft.splitAll
      ? allIds
      : draft.assigned
          .map((name) => participantIdByName(name))
          .filter((id): id is number => id != null)
    return picked.length > 0 ? picked : allIds
  }

  /**
   * Ganti seluruh pembayar expense (multi-payer).
   */
  async function syncExpensePayments(expenseId: number, payers: ExpenseDraft['payers']) {
    try {
      await replaceExpensePaymentsApi(
        publicId,
        {
          expenseId,
          payments: payers
            .filter((p) => p.participantId > 0 && p.amount > 0)
            .map((p) => ({ participantId: p.participantId, amount: p.amount }))
        },
        bill?.currency ?? 'IDR',
        claimedOrUndefined()
      )
      await load(false)
    } catch {
      toastStore.show('✓ Tersimpan, tapi pencatatan pembayaran gagal')
    }
  }

  function sameIdList(a: number[], b: number[]): boolean {
    if (a.length !== b.length) return false
    const sorted = [...b].sort((x, y) => x - y)
    return [...a].sort((x, y) => x - y).every((v, i) => v === sorted[i])
  }
  async function submitExpense(draft: ExpenseDraft) {
    if (!guardWritable()) return
    if (expenseLimitReached) {
      toastStore.show('Batas 15 transaksi Free tercapai — upgrade ke Pro')
      return
    }
    // created_by backend = peserta yang login (hasil claim), untuk log activity.
    const actorId = getClaimedParticipant(publicId)
    if (actorId == null) {
      toastStore.show('Klaim dulu sebagai peserta biar tercatat di log')
      showClaimModal = true
      return
    }

    const allIds = participants.map((p) => p.id)
    const ids = resolveTargetIds(draft)

    try {
      const category = findCategoryId(categoryList, draft.category)
      let expenseIdForPayment = NaN
      const created = await createExpenseApi(
        {
          public_id: publicId,
          title: draft.name,
          type: draft.isDetail ? 'DETAIL' : 'SIMPLE',
          date: draft.date,
          // Contoh kontrak DETAIL tidak kirim amount (dihitung dari items).
          ...(draft.isDetail ? {} : { amount: draft.amount }),
          ...(category != null ? { category } : {}),
          created_by: actorId,
          participants: ids
        },
        bill?.currency ?? 'IDR',
        claimedOrUndefined()
      )

      if (draft.isDetail && draft.items.length > 0) {
        // Response create bawa id expense -> pakai langsung. Fallback:
        // cari expense terbaru berjudul sama kalau id tidak ada.
        let expenseId = created.id
        if (!Number.isFinite(expenseId)) {
          await load(false)
          const fresh = (bill?.expenses ?? [])
            .filter((e) => e.name === draft.name)
            .sort((a, b) => b.id - a.id)[0]
          expenseId = fresh?.id ?? NaN
        }
        expenseIdForPayment = expenseId
        if (Number.isFinite(expenseId)) {
          for (const item of draft.items) {
            // Item tanpa assign = ikut semua (konsisten perilaku backend []).
            const itemIds = item.assignees.length > 0 ? item.assignees : allIds
            await createExpenseItemApi(
              publicId,
              expenseId,
              { name: item.name, price: item.price, quantity: item.quantity, participants: itemIds },
              bill?.currency ?? 'IDR',
              claimedOrUndefined()
            )
          }
          expenseIdForPayment = expenseId
        }
        await load(false)
      } else {
        await load(false)
        expenseIdForPayment = created.id
      }

      // Auto-catat pembayaran: payer expense jadi kreditur -> settlements muncul.
      // Upsert per (expense, payer) jadi aman dipanggil ulang.
      if (Number.isFinite(expenseIdForPayment)) {
        await syncExpensePayments(expenseIdForPayment, draft.payers)
      }

      showExpenseModal = false
      toastStore.show('✓ Pengeluaran ditambahkan')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  // ── Mutasi: ubah expense ──
  async function submitEdit(target: Expense, draft: ExpenseDraft) {
    if (!guardWritable()) return
    const actorId = getClaimedParticipant(publicId)
    if (actorId == null) {
      toastStore.show('Klaim dulu sebagai peserta biar tercatat di log')
      showClaimModal = true
      return
    }

    const allIds = participants.map((p) => p.id)
    const ids = resolveTargetIds(draft)

    try {
      const category = findCategoryId(categoryList, draft.category)
      await updateExpenseApi(
        publicId,
        target.id,
        {
          title: draft.name,
          date: draft.date,
          // DETAIL: amount diabaikan BE (resync dari items).
          ...(draft.isDetail ? {} : { amount: draft.amount }),
          ...(category != null ? { category } : {}),
          participants: ids
        },
        bill?.currency ?? 'IDR',
        claimedOrUndefined()
      )

      if (draft.isDetail) {
        const origById = new Map(
          target.items.filter((i) => i.id != null).map((i) => [i.id as number, i])
        )
        const seen = new Set<number>()
        for (const item of draft.items) {
          const itemIds = item.assignees.length > 0 ? item.assignees : allIds
          if (item.id != null && origById.has(item.id)) {
            seen.add(item.id)
            const orig = origById.get(item.id)!
            if (
              orig.name !== item.name ||
              orig.price !== item.price ||
              orig.quantity !== item.quantity ||
              !sameIdList(orig.assignees, itemIds)
            ) {
              await updateExpenseItemApi(
                publicId,
                target.id,
                item.id,
                { name: item.name, price: item.price, quantity: item.quantity, participants: itemIds },
                bill?.currency ?? 'IDR',
                claimedOrUndefined()
              )
            }
          } else {
            await createExpenseItemApi(
              publicId,
              target.id,
              { name: item.name, price: item.price, quantity: item.quantity, participants: itemIds },
              bill?.currency ?? 'IDR',
              claimedOrUndefined()
            )
          }
        }
        for (const orig of target.items) {
          if (orig.id != null && !seen.has(orig.id)) {
            await deleteExpenseItemApi(publicId, target.id, orig.id, claimedOrUndefined())
          }
        }
      }

      await load(false)
      await syncExpensePayments(target.id, draft.payers)

      editingExpense = null
      showExpenseModal = false
      toastStore.show('✓ Perubahan disimpan')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleDeleteExpense(id: number) {
    if (!guardWritable()) return
    try {
      await deleteExpenseApi(publicId, id, claimedOrUndefined())
      editingExpense = null
      showExpenseModal = false
      await load(false)
      toastStore.show('✓ Pengeluaran dihapus')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  function handleModalSubmit(draft: ExpenseDraft) {
    if (editingExpense) void submitEdit(editingExpense, draft)
    else void submitExpense(draft)
  }

  // ── Mutasi: peserta (via Kelola Anggota — aktor = member yang login) ──
  async function handleAddParticipant(name: string) {
    if (!guardWritable()) return
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    try {
      await upsertParticipantApi(
        publicId,
        { name, is_owner: false },
        claimedOrUndefined()
      )
      await load(false)
      toastStore.show(`✓ ${name} ditambahkan`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleRemoveParticipant(id: number) {
    if (!guardWritable()) return
    const p = participants.find((p) => p.id === id)
    try {
      await deleteParticipantApi(publicId, id, claimedOrUndefined())
      if (claimedId === id) clearClaim(publicId)
      await load(false)
      if (p) toastStore.show(`${p.name} dihapus`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleLeaveBill() {
    if (!claimedId) return
    if (typeof window !== 'undefined' && !window.confirm('Keluar dari bill ini?')) return
    try {
      await deleteParticipantApi(publicId, claimedId, claimedId)
      clearClaim(publicId)
      claimDismissed = true
      identityRev++
      await load(false)
      toastStore.show('✓ Kamu keluar dari bill')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  // ── Claim flow ──
  // Klaim = tautkan baris peserta ke user (syarat masuk dashboard),
  // lalu simpan lokal. Gagal link bukan fatal (tetap bisa lihat/edit).
  async function handleClaim(id: number) {
    if (!guardWritable()) return
    const p = participants.find((p) => p.id === id)
    const uid = getUserId() ?? undefined
    if (uid != null) {
      try {
        await upsertParticipantApi(
          publicId,
          { id, name: p?.name ?? '', user_id: uid },
          claimedOrUndefined()
        )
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
    if (!guardWritable()) return
    if (participantLimitReached) {
      toastStore.show('Batas 5 peserta Free tercapai — upgrade ke Pro')
      return
    }
    const clean = name.trim()
    if (!clean) return
    // Nama sudah ada -> klaim yang existing, jangan duplikat.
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

  // (tidak ada lagi state dummy — activities diisi dari endpoint)
</script>

<svelte:head>
  <title>SplitKita — {bill?.name ?? 'Group Bill'}</title>
</svelte:head>

<div class="min-h-dvh pb-[calc(7rem+env(safe-area-inset-bottom))]">
  {#if loading}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-sk-text2">
      <Icon icon={RotateCw} size={22} class="animate-spin" />
      <p class="text-sm">Memuat tagihan…</p>
    </div>
  {:else if loadError || !bill}
    <div class="px-5 pt-24 flex flex-col items-center gap-3 text-center">
      <Icon icon={TriangleAlert} size={28} class="text-[#fbbf24]" />
      <p class="text-sm font-semibold">{loadError || 'Bill tidak ditemukan.'}</p>
      <p class="text-xs text-sk-text2">Pastikan link benar dan backend jalan.</p>
      <button type="button" onclick={() => load()} class="sk-btn-ghost px-5 py-2.5 text-sm">Coba lagi</button>
      <a href="/dashboard" class="text-xs text-sk-text2">← Kembali ke dashboard</a>
    </div>
  {:else}
    {#if readOnly}
      <div
        class="mx-5 mt-5 px-3.5 py-2.5 rounded-sk-sm bg-yellow-500/6 border border-yellow-500/20 text-xs text-sk-text2 flex items-center gap-2"
      >
        <Icon icon={TriangleAlert} size={14} class="flex-shrink-0" />
        <span class="flex-1">Masa aktif bill sudah habis. Data bisa dilihat, tapi tidak bisa diubah.</span>
        <a href="/upgrade" class="text-xs font-bold text-[#7c6aff] flex-shrink-0 no-underline">
          Upgrade
        </a>
      </div>
    {/if}

    <GroupHeader
      {participants}
      activeId={activeParticipantId}
      onSelect={(id) => (activeParticipantId = id)}
      onAddClick={openParticipants}
      title={bill.name}
      titleIcon={Users}
      code={publicId.toUpperCase()}
      itemCount={expenses.length}
      readOnly={readOnly}
    />

    {#if !readOnly && claimedId == null}
      <div class="mx-5 mb-4 px-3.5 py-2.5 rounded-sk-sm border border-dashed border-[rgba(124,106,255,0.30)] flex items-center gap-2.5 no-print">
        <Icon icon={UserRoundPlus} size={15} class="text-[#7c6aff] flex-shrink-0" />
        <span class="flex-1 text-xs text-sk-text2">Kamu belum terdaftar di bill ini.</span>
        <button
          type="button"
          onclick={() => (showClaimModal = true)}
          class="text-xs font-bold text-[#7c6aff] flex-shrink-0"
        >
          Klaim / Gabung
        </button>
      </div>
    {:else if claimedName}
      <div class="mx-5 mb-4 flex items-center justify-between gap-2 text-xs text-sk-text3 no-print">
        <span>Masuk sebagai <strong class="text-sk-text2">{claimedName}</strong></span>
        {#if !isOwner && !readOnly}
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

    {#if !premium && (maxParticipants > 0 || maxExpenses > 0)}
      <div class="mx-5 mb-4 flex items-center gap-2 text-xs font-mono text-sk-text2 no-print">
        {#if maxParticipants > 0}
          <span class="px-2 py-1 rounded-sk-pill border border-sk bg-sk-surface2">
            Peserta {participants.length}/{maxParticipants}
          </span>
        {/if}
        {#if maxExpenses > 0}
          <span class="px-2 py-1 rounded-sk-pill border border-sk bg-sk-surface2">
            Transaksi {expenses.length}/{maxExpenses}
          </span>
        {/if}
        <a href="/upgrade" class="ml-auto text-[#7c6aff] font-bold no-underline">Pro →</a>
      </div>
    {/if}

    <SummaryCard
      totalAmount={totalAmount}
      expenseCount={expenses.length}
      perPerson={perPerson}
      currency={bill.currency}
    />

    <!-- ── EXPENSES ── -->
    <div class="px-5 mb-7 animate-fade-up animate-fade-up-2">
      <div class="flex items-center justify-between mb-3.5">
        <span class="sk-section-title">Pengeluaran</span>
        <button
          type="button"
          onclick={openNewExpense}
          disabled={readOnly || expenseLimitReached}
          class="w-7 h-7 rounded-lg bg-[#7c6aff] hover:bg-[rgba(124,106,255,0.85)] text-white flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-[0_2px_8px_rgba(124,106,255,0.35)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
          aria-label="Tambah pengeluaran"
        >
          <Icon icon={Plus} size={16} strokeWidth={2.5} />
        </button>
      </div>

      <!-- ── CATEGORY FILTER: scroll horizontal (touch native, mouse via wheelX + dragX) -->
      <div
        class="flex gap-1.5 overflow-x-auto scrollbar-none touch-pan-x drag-scroll mb-4"
        use:wheelX
        use:dragX
        use:fadeX
      >
        {#each TABS as tab}
          <button
            type="button"
            onclick={() => (activeTab = tab)}
            class="flex-shrink-0 px-3.5 py-1.5 rounded-sk-pill text-xs font-semibold border transition-all duration-200"
            class:bg-[#7c6aff]={activeTab === tab}
            class:border-[#7c6aff]={activeTab === tab}
            class:text-white={activeTab === tab}
            class:shadow-[0_2px_8px_rgba(124,106,255,0.3)]={activeTab === tab}
            class:border-sk={activeTab !== tab}
            class:text-sk-text2={activeTab !== tab}
            class:bg-sk-surface={activeTab !== tab}
          >
            {tab}
          </button>
        {/each}
      </div>

      {#if filteredExpenses.length === 0}
        <p class="text-xs text-sk-text3 text-center py-6">Belum ada pengeluaran.</p>
      {:else}
        {#each filteredExpenses as expense (expense.id)}
          <ExpenseCard
            {expense}
            memberCount={expense.splitCount ?? participants.length}
            currency={bill.currency}
            onToggle={toggleExpand}
            onEdit={openEdit}
          />
        {/each}
      {/if}
    </div>

    <!-- ── BALANCES ── -->
    <div class="px-5 mb-7 animate-fade-up animate-fade-up-3">
      <div class="flex items-center justify-between mb-3.5">
        <span class="sk-section-title">Saldo & Utang</span>
        <div class="flex items-center gap-2">
          <span class="text-xs text-sk-text2">disederhanakan</span>
          {#if balances.length > 0}
            <button
              type="button"
              onclick={remindAll}
              class="text-xs font-bold text-[#6affd4] hover:underline"
            >
              Tagih semua
            </button>
          {/if}
        </div>
      </div>

      {#if balances.length === 0}
        <p class="text-xs text-sk-text3 text-center py-6">Tidak ada utang. Semua beres.</p>
      {:else}
        {#each balances as b (b.id)}
          <BalanceCard
            balance={b}
            currency={bill.currency}
            onMarkPaid={markPaid}
            onRemind={remindBill}
            locked={!canMarkPaid || readOnly}
            onLockedClick={() => (window.location.href = '/upgrade')}
          />
        {/each}
      {/if}

      {#if !canMarkPaid}
        <div
          class="p-3.5 rounded-sk border border-dashed border-[rgba(124,106,255,0.30)] flex items-center justify-between gap-4 mt-1"
          style="background:linear-gradient(90deg,rgba(124,106,255,0.08),rgba(255,106,142,0.06))"
        >
          <div>
            <div class="text-xs font-semibold mb-0.5">Unlock Mark as Paid</div>
            <div class="text-xs text-sk-text2">Upgrade ke Pro untuk semua fitur</div>
          </div>
          <a
            href="/upgrade"
            class="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex-shrink-0 no-underline transition-all duration-200 hover:-translate-y-0.5 flex items-center gap-1"
            style="background:linear-gradient(135deg,#7c6aff,#ff6a8e);box-shadow:0 4px 12px rgba(124,106,255,0.3)"
          >
            <Icon icon={Sparkles} size={13} /> Pro
          </a>
        </div>
      {/if}
    </div>

    {#if bill.settlementPayments.length > 0}
      <div class="px-5 mb-7 animate-fade-up animate-fade-up-3">
        <div class="flex items-center justify-between mb-3.5">
          <span class="sk-section-title">Riwayat Pelunasan</span>
          <span class="text-xs text-sk-text2">{bill.settlementPayments.length} pembayaran</span>
        </div>
        <SettlementHistory
          payments={bill.settlementPayments}
          currency={bill.currency}
          canDelete={isOwner && !readOnly}
          onDelete={handleDeleteSettlement}
        />
      </div>
    {/if}

    <BillAnalytics
      kind="group"
      currency={bill.currency}
      canView={canMarkPaid}
      {participants}
      {expenses}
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

<!-- ── FIXED BOTTOM BAR (ala split: total + bagikan; aksi, tidak ikut cetak) ── -->
{#if !loading && bill}
  <div
    class="fixed inset-x-0 bottom-0 mx-auto w-full max-w-[420px] md:max-w-[560px] lg:max-w-[680px] z-40 border-t border-sk backdrop-blur-xl px-5 pt-3.5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] bg-sk-bg/93 no-print"
  >
    <div class="flex items-center gap-3">
      <div class="flex-1">
        <div class="text-[11px] font-mono text-sk-text2 mb-0.5">Total Pengeluaran</div>
        <div class="text-xl font-extrabold font-mono text-[#7c6aff]">
          {formatMoney(totalAmount, bill.currency)}
        </div>
      </div>
      <button type="button" onclick={() => (showShareModal = true)} class="sk-btn-primary px-5 py-3 gap-2">
        <Icon icon={Share2} size={15} strokeWidth={2} />
        Bagikan
      </button>
    </div>
  </div>
{/if}

{#if showExpenseModal && !readOnly && bill}
  <ExpenseModal
    {participants}
    categories={TABS.slice(1)}
    currency={bill.currency}
    defaultPayer={claimedName}
    editing={editingExpense}
    onClose={closeExpenseModal}
    onSubmit={handleModalSubmit}
    onDelete={handleDeleteExpense}
    canDelete={isOwner}
  />
{/if}

{#if showParticipantModal && !readOnly && bill}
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

{#if showClaimModal && !readOnly && bill}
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

{#if payTarget && bill}
  <SettlementPayModal
    from={payTarget.from}
    to={payTarget.to}
    maxAmount={payTarget.amount}
    currency={bill.currency}
    onClose={() => (payTarget = null)}
    onSubmit={submitSettlement}
  />
{/if}

{#if showShareModal && bill}
  <SplitShareModal
    title={bill.name}
    itemCount={expenses.length}
    unitLabel="transaksi"
    memberCount={participants.length}
    total={totalAmount}
    currency={bill.currency}
    {shareUrl}
    publicId={publicId}
    canExport={canMarkPaid}
    onUpgrade={() => (window.location.href = '/upgrade')}
    onClose={() => (showShareModal = false)}
  />
{/if}
