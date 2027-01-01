<script lang="ts">
  import { page } from '$app/state'
  import GroupHeader from '$lib/components/group/GroupHeader.svelte'
  import BalanceCard from '$lib/components/group/BalanceCard.svelte'
  import SettlementHistory from '$lib/components/group/SettlementHistory.svelte'
  import SettlementPayModal from '$lib/components/group/SettlementPayModal.svelte'
  import ActivityList from '$lib/components/group/ActivityList.svelte'
  import BillAnalytics from '$lib/components/analytics/BillAnalytics.svelte'
  import ParticipantModal from '$lib/components/group/ParticipantModal.svelte'
  import ClaimModal from '$lib/components/group/ClaimModal.svelte'
  import SplitItemCard, { type ItemRow } from '$lib/components/split/SplitItemCard.svelte'
  import SplitAdjustments, { type AdjustmentField } from '$lib/components/split/SplitAdjustments.svelte'
  import SplitSummary from '$lib/components/split/SplitSummary.svelte'
  import SplitBreakdown from '$lib/components/split/SplitBreakdown.svelte'
  import SplitShareModal from '$lib/components/split/SplitShareModal.svelte'
  import SplitOcrModal from '$lib/components/split/SplitOcrModal.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { Plus, TriangleAlert, RotateCw, UserRoundPlus, ReceiptText, ScanLine, ChevronDown, Share2 } from 'lucide-svelte'
  import { toastStore } from '$lib/stores.svelte'
  import { settingsStore } from '$lib/settings.svelte'
  import { formatMoney } from '$lib/money'
  import { ApiError, toUserMessage } from '$lib/api/client'
  import { getSplitBill, mapSplitBill, type SplitBillView } from '$lib/api/split'
  import {
    createExpenseItemApi,
    updateExpenseItemApi,
    deleteExpenseItemApi,
    updateExpenseApi,
    joinGroupBill,
    upsertParticipantApi,
    deleteParticipantApi,
    recordPaymentApi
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
  import type { ParsedReceipt } from '$lib/ocr'
  import type { Activity, Balance } from '$lib/types'

  const publicId = $derived(page.params.id ?? '')

  // ── Server state ──
  let bill = $state<SplitBillView | null>(null)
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
        getSplitBill(publicId),
        getActivities(publicId, 20, 'split-bills').catch(() => [])
      ])
      bill = mapSplitBill(dto)
      activities = acts.map((a) => mapActivityItem(a, dto.currency))
      if (announce) loadError = ''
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
  let showShareModal = $state(false)
  let payTarget = $state<Balance | null>(null)
  let showOcrModal = $state(false)
  let showParticipantModal = $state(false)
  let showClaimModal = $state(false)
  let claimDismissed = $state(false)
  // Reaktivitas klaim: localStorage tidak reaktif -> version counter.
  let identityRev = $state(0)
  // Payer se-level bill (asumsi split = 1 payer).
  let payerId = $state<number | null>(null)

  const items = $derived(bill?.items ?? [])
  const participants = $derived(bill?.participants ?? [])
  const currency = $derived(bill?.currency ?? 'IDR')
  const totalAmount = $derived(bill?.totalAmount ?? 0)
  const subtotal = $derived(totalAmount - (bill?.tax ?? 0) - (bill?.serviceCharge ?? 0) + (bill?.discount ?? 0))
  const balances = $derived(bill?.balances ?? [])
  const readOnly = $derived(bill?.readOnly ?? false)
  const canMarkPaid = $derived((bill?.plan === 'premium') || (bill?.viewerIsPremium ?? false))
  const owedById = $derived(bill?.owedById ?? {})
  const claimedId = $derived.by(() => {
    void identityRev
    return getClaimedParticipant(publicId)
  })
  const claimedName = $derived(participants.find((p) => p.id === claimedId)?.name)
  const isOwner = $derived(participants.find((p) => p.id === claimedId)?.isOwner ?? false)

  // Default payer: yang sudah tercatat membayar -> pengklaim.
  $effect(() => {
    if (payerId == null && bill) {
      payerId = bill.paidById ?? claimedId
    }
  })

  // Auto-buka claim: ada peserta + belum klaim + belum di-dismiss.
  $effect(() => {
    if (!loading && bill && participants.length > 0 && claimedId == null && !claimDismissed) {
      showClaimModal = true
    }
  })

  const claimedOrUndefined = () => claimedId ?? undefined
  const allIds = () => participants.map((p) => p.id)

  /** Catat ulang payer setelah total berubah (upsert, aman dipanggil ulang). */
  async function syncPayment(oldId?: number | null) {
    if (!bill || payerId == null) return
    try {
      await recordPaymentApi(
        publicId,
        {
          expense_id: bill.expenseId,
          participant_id: payerId,
          ...(oldId != null && oldId !== payerId ? { old_participant_id: oldId } : {}),
          amount: bill.totalAmount
        },
        currency
      )
      await load(false)
    } catch {
      toastStore.show('✓ Tersimpan, tapi pencatatan pembayaran gagal')
    }
  }

  async function refreshAfterTotalChange() {
    await load(false)
    await syncPayment()
  }

  // ── Draft lokal: baris baru belum menyentuh server (tanpa log sampah).
  //  id negatif = draft; tersimpan ke server saat commit pertama bernama.
  let draftSeq = $state(0)
  let drafts = $state<ItemRow[]>([])

  // ── Mutasi: item (default BELUM assign — user pilih sadar;
  //  "Semua" tersedia per baris untuk kasus borongan) ──
  function addItem() {
    draftSeq -= 1
    drafts = [...drafts, { id: draftSeq, name: '', price: null, quantity: 1, assignees: [] }]
  }

  async function commitItem(id: number, patch: { name: string; price: number; quantity: number }) {
    if (!bill) return
    // Draft: POST hanya bila sudah bernama; kosong = tetap draft diam.
    if (id < 0) {
      if (!patch.name.trim()) {
        toastStore.show('Isi nama item dulu')
        return
      }
      try {
        const draft = drafts.find((d) => d.id === id)
        await createExpenseItemApi(
          publicId,
          (bill as SplitBillView).expenseId,
          {
            name: patch.name.trim(),
            price: patch.price,
            quantity: patch.quantity,
            participants: draft?.assignees ?? []
          },
          currency,
          claimedOrUndefined()
        )
        drafts = drafts.filter((d) => d.id !== id)
        await refreshAfterTotalChange()
        toastStore.show('✓ Item ditambahkan — pilih pesertanya')
      } catch (e) {
        toastStore.show(toUserMessage(e))
      }
      return
    }
    try {
      await updateExpenseItemApi(publicId, bill.expenseId, id, patch, currency, claimedOrUndefined())
      await refreshAfterTotalChange()
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function toggleAssignee(id: number, pid: number) {
    // Draft: ubah lokal saja.
    if (id < 0) {
      drafts = drafts.map((d) => {
        if (d.id !== id) return d
        const has = d.assignees.includes(pid)
        if (has && d.assignees.length === 1) {
          toastStore.show('Minimal 1 peserta harus dipilih')
          return d
        }
        return { ...d, assignees: has ? d.assignees.filter((x) => x !== pid) : [...d.assignees, pid] }
      })
      return
    }
    if (!bill) return
    const item = items.find((i) => i.id === id)
    if (!item) return
    const has = item.assignees.includes(pid)
    if (has && item.assignees.length === 1) {
      toastStore.show('Minimal 1 peserta harus dipilih')
      return
    }
    try {
      await updateExpenseItemApi(
        publicId,
        bill.expenseId,
        id,
        { participants: has ? item.assignees.filter((x) => x !== pid) : [...item.assignees, pid] },
        currency,
        claimedOrUndefined()
      )
      await load(false)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function assignAllItem(id: number) {
    if (id < 0) {
      drafts = drafts.map((d) => (d.id === id ? { ...d, assignees: allIds() } : d))
      return
    }
    if (!bill) return
    try {
      await updateExpenseItemApi(
        publicId,
        bill.expenseId,
        id,
        { participants: allIds() },
        currency,
        claimedOrUndefined()
      )
      await load(false)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function deleteItem(id: number) {
    // Draft kosong: buang lokal tanpa request.
    if (id < 0) {
      drafts = drafts.filter((d) => d.id !== id)
      return
    }
    if (!bill) return
    try {
      await deleteExpenseItemApi(publicId, bill.expenseId, id, claimedOrUndefined())
      await refreshAfterTotalChange()
      toastStore.show('Item dihapus')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  // ── Mutasi: adjustments (nominal, bukan persen) ──
  async function commitAdjustment(field: AdjustmentField, value: number | null) {
    if (!bill) return
    const key = field === 'discount' ? 'discount' : field === 'tax' ? 'tax' : 'charge'
    try {
      await updateExpenseApi(
        publicId,
        bill.expenseId,
        { [key]: value ?? 0 },
        currency,
        claimedOrUndefined()
      )
      await refreshAfterTotalChange()
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  // ── Mutasi: payer (asumsi split = 1 payer) ──
  async function changePayer(nextId: number) {
    const old = payerId
    payerId = nextId
    await syncPayment(old)
  }

  // ── Mutasi: peserta ──
  async function handleAddParticipant(name: string) {
    try {
      await upsertParticipantApi(publicId, { name, is_owner: false }, claimedOrUndefined())
      await load(false)
      toastStore.show(`✓ ${name} ditambahkan`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  async function handleRemoveParticipant(id: number) {
    const p = participants.find((p) => p.id === id)
    try {
      await deleteParticipantApi(publicId, id, claimedOrUndefined())
      if (claimedId === id) {
        clearClaim(publicId)
        identityRev++
      }
      if (payerId === id) payerId = null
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
      if (payerId === claimedId) payerId = null
      await load(false)
      toastStore.show('✓ Kamu keluar dari bill')
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  function markPaid(id: number) {
    if (readOnly) {
      toastStore.show('Bill ini read-only — upgrade ke Pro untuk lanjut')
      return
    }
    const bal = balances.find((b) => b.id === id)
    if (bal) payTarget = bal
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
    const lines = balances.map((b) =>
      prefs.reminder_include_amount
        ? `- ${b.from} → ${b.to}: ${formatMoney(b.amount, currency)}`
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
      toastStore.show('Bill ini read-only — upgrade ke Pro untuk lanjut')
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

  // ── Claim flow (link user agar bill masuk dashboard) ──
  async function handleClaim(id: number) {
    const p = participants.find((p) => p.id === id)
    const uid = getUserId() ?? undefined
    if (uid != null) {
      try {
        await upsertParticipantApi(publicId, { id, name: p?.name ?? '', user_id: uid }, claimedOrUndefined())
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


  // ── OCR: hasil scan -> POST per item (belum assign, user pilih) +
  //  isi pajak/service/diskon HANYA yang masih 0 (tidak menimpa input user).
  async function applyOcr(result: ParsedReceipt) {
    if (!bill) return
    try {
      for (const it of result.items) {
        await createExpenseItemApi(
          publicId,
          (bill as SplitBillView).expenseId,
          { name: it.name, price: it.price, quantity: it.qty, participants: [] },
          currency,
          claimedOrUndefined()
        )
      }
      const fills: { tax?: number; charge?: number; discount?: number } = {}
      if (result.tax > 0 && bill.tax === 0) fills.tax = result.tax
      if (result.serviceCharge > 0 && bill.serviceCharge === 0) fills.charge = result.serviceCharge
      if (result.discount > 0 && bill.discount === 0) fills.discount = result.discount
      if (Object.keys(fills).length > 0) {
        await updateExpenseApi(
          publicId,
          (bill as SplitBillView).expenseId,
          fills,
          currency,
          claimedOrUndefined()
        )
      }
      showOcrModal = false
      await refreshAfterTotalChange()
      const extra = Object.keys(fills).length > 0 ? ' + pajak/service/diskon otomatis' : ''
      toastStore.show(`✓ ${result.items.length} item dari struk ditambahkan${extra}`)
    } catch (e) {
      toastStore.show(toUserMessage(e))
    }
  }

  const shareUrl = $derived(typeof window !== 'undefined' ? window.location.href : '')
</script>

<svelte:head>
  <title>SplitKita — {bill?.name ?? 'Split Bill'}</title>
</svelte:head>

<div class="relative z-10 min-h-dvh pb-[calc(8rem+env(safe-area-inset-bottom))]">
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
    {#if bill.status !== 'ACTIVE'}
      <div
        class="mx-5 mt-5 px-3.5 py-2.5 rounded-sk-sm bg-yellow-500/6 border border-yellow-500/20 text-xs text-sk-text2 flex items-center gap-2"
      >
        <Icon icon={TriangleAlert} size={14} class="flex-shrink-0" />
        <span>Bill ini berstatus {bill.status}.</span>
      </div>
    {/if}

    <GroupHeader
      participants={participants}
      activeId={activeParticipantId}
      onSelect={(id) => (activeParticipantId = id)}
      onAddClick={() => (showParticipantModal = true)}
      title={bill.name}
      titleIcon={ReceiptText}
      code={publicId.toUpperCase()}
      date={bill.date}
      itemCount={items.length}
    />

    {#if claimedId == null}
      <div class="mx-5 mb-4 px-3.5 py-2.5 rounded-sk-sm border border-dashed border-[rgba(124,106,255,0.30)] flex items-center gap-2.5 no-print">
        <Icon icon={UserRoundPlus} size={15} class="text-[#7c6aff] flex-shrink-0" />
        <span class="flex-1 text-xs text-sk-text2">Kamu belum terdaftar di bill ini.</span>
        <button type="button" onclick={() => (showClaimModal = true)} class="text-xs font-bold text-[#7c6aff] flex-shrink-0">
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

    <!-- ── OCR BANNER (simulasi; aksi, tidak ikut cetak) ── -->
    <div class="px-5 pt-5 animate-fade-up animate-fade-up-1 no-print">
      <button
        type="button"
        onclick={() => (showOcrModal = true)}
        class="w-full flex items-center gap-3 px-4 py-3 rounded-sk border-[1.5px] border-dashed transition-all duration-200 text-left hover:border-[#7c6aff] hover:bg-[rgba(124,106,255,0.06)]"
        style="border-color:rgba(124,106,255,0.35);background:rgba(124,106,255,0.04)"
      >
        <div class="w-9 h-9 rounded-sk-sm flex items-center justify-center flex-shrink-0" style="background:rgba(124,106,255,0.15)">
          <Icon icon={ScanLine} size={18} class="text-[#7c6aff]" />
        </div>
        <div class="flex-1">
          <div class="text-sm font-semibold text-[#7c6aff]">Scan struk / OCR</div>
          <div class="text-xs text-sk-text2 mt-0.5">Foto struk, item otomatis terdeteksi</div>
        </div>
        <Icon icon={ChevronDown} size={14} class="text-sk-text3 flex-shrink-0" />
      </button>
    </div>

    <!-- ── ITEMS ── -->
    <div class="px-5 mt-6 animate-fade-up animate-fade-up-2">
      <div class="flex items-center justify-between mb-3.5">
        <span class="sk-section-title">Item Struk</span>
        <span class="text-xs text-sk-text2">{items.length} item</span>
      </div>

      {#if items.length === 0 && drafts.length === 0}
        <p class="text-xs text-sk-text3 text-center py-6">Belum ada item. Tambah manual atau scan struk.</p>
      {:else}
        {#each [...drafts, ...items] as item (item.id)}
          <SplitItemCard
            {item}
            {participants}
            {currency}
            canDelete={isOwner}
            onCommit={commitItem}
            onDelete={deleteItem}
            onToggleAssignee={toggleAssignee}
            onAssignAll={assignAllItem}
          />
        {/each}
      {/if}

      <button
        type="button"
        onclick={addItem}
        class="w-full py-2.5 border-[1.5px] border-dashed border-sk rounded-sk-sm text-xs font-semibold text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all duration-200 flex items-center justify-center gap-1.5 mt-1"
      >
        <Icon icon={Plus} size={14} /> Tambah Item
      </button>
    </div>

    <!-- ── PAYER (kontrol; info pembayar tercermin di Saldo & Utang) ── -->
    <div class="px-5 mt-6 animate-fade-up animate-fade-up-3 no-print">
      <span class="sk-section-title block mb-3">Dibayar Oleh</span>
      <div class="sk-card p-4 flex items-center gap-3">
        <div class="flex-1">
          <label class="sk-label" for="splitPayer">Pembayar (1 orang)</label>
          <select
            id="splitPayer"
            value={payerId ?? ''}
            onchange={(e) => {
              const next = parseInt((e.target as HTMLSelectElement).value, 10)
              if (Number.isFinite(next)) void changePayer(next)
            }}
            class="sk-input text-sm appearance-none"
          >
            <option value="" disabled>Pilih pembayar…</option>
            {#each participants as p}
              <option value={p.id}>{p.name}</option>
            {/each}
          </select>
          <p class="text-xs text-sk-text3 mt-1">Akan tercatat sebagai pembayar.</p>
        </div>
      </div>
    </div>

    <SplitAdjustments
      discount={bill.discount}
      tax={bill.tax}
      serviceCharge={bill.serviceCharge}
      {subtotal}
      {currency}
      onCommit={commitAdjustment}
    />

    <SplitSummary
      {subtotal}
      discount={bill.discount}
      tax={bill.tax}
      serviceCharge={bill.serviceCharge}
      total={totalAmount}
      {currency}
    />

    <SplitBreakdown {items} {participants} {owedById} {currency} />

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
            currency={currency}
            onMarkPaid={markPaid}
            onRemind={remindBill}
            locked={!canMarkPaid || readOnly}
            onLockedClick={() => (window.location.href = '/upgrade')}
          />
        {/each}
      {/if}

      {#if !canMarkPaid}
        <a
          href="/upgrade"
          class="mt-1 p-3.5 rounded-sk border border-dashed border-[rgba(124,106,255,0.30)] flex items-center justify-between gap-4 no-underline"
          style="background:linear-gradient(90deg,rgba(124,106,255,0.08),rgba(255,106,142,0.06))"
        >
          <div>
            <div class="text-xs font-semibold mb-0.5 text-sk-text">Unlock Mark as Paid</div>
            <div class="text-xs text-sk-text2">Upgrade ke Pro untuk semua fitur</div>
          </div>
          <span class="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex-shrink-0" style="background:linear-gradient(135deg,#7c6aff,#ff6a8e)">Pro</span>
        </a>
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
          {currency}
          canDelete={isOwner && !readOnly}
          onDelete={handleDeleteSettlement}
        />
      </div>
    {/if}

    <BillAnalytics
      kind="split"
      {currency}
      canView={canMarkPaid}
      {participants}
      splitItems={items.map((i) => ({ name: i.name, subtotal: i.subtotal }))}
      {owedById}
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

<!-- ── FIXED BOTTOM BAR (aksi; tidak ikut cetak) ── -->
{#if !loading && bill}
  <div
    class="fixed inset-x-0 bottom-0 mx-auto w-full max-w-[420px] md:max-w-[560px] lg:max-w-[680px] z-40 border-t border-sk backdrop-blur-xl px-5 pt-3.5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] bg-sk-bg/93 no-print"
  >
    <div class="flex items-center gap-3">
      <div class="flex-1">
        <div class="text-[11px] font-mono text-sk-text2 mb-0.5">Grand Total</div>
        <div class="text-xl font-extrabold font-mono text-[#7c6aff]">{formatMoney(totalAmount, currency)}</div>
      </div>
      <button type="button" onclick={() => (showShareModal = true)} class="sk-btn-primary px-5 py-3 gap-2">
        <Icon icon={Share2} size={15} strokeWidth={2} />
        Bagikan
      </button>
    </div>
  </div>
{/if}

{#if showParticipantModal && bill}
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

{#if showClaimModal && bill}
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
    itemCount={items.length}
    memberCount={participants.length}
    total={totalAmount}
    {currency}
    {shareUrl}
    publicId={publicId}
    canExport={canMarkPaid}
    onUpgrade={() => (window.location.href = '/upgrade')}
    onClose={() => (showShareModal = false)}
  />
{/if}

{#if showOcrModal && bill}
  <SplitOcrModal {currency} onApply={applyOcr} onClose={() => (showOcrModal = false)} />
{/if}
