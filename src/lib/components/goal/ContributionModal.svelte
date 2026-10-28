<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import Icon from '$lib/components/ui/Icon.svelte'
  import MoneyInput from '$lib/components/ui/MoneyInput.svelte'
  import { CheckCircle2, Target, X } from 'lucide-svelte'
  import type { Participant } from '$lib/types'

  interface Props {
    participants: Participant[]
    currency?: string
    /** Default ke peserta yang sudah diklaim (bila ada). */
    defaultParticipantId?: number | null
    onClose: () => void
    onSubmit: (participantId: number, amount: number, note: string) => void
  }

  let {
    participants,
    currency = 'IDR',
    defaultParticipantId = null,
    onClose,
    onSubmit
  }: Props = $props()

  let chosenId = $state<number | null>(null)
  const participantId = $derived(chosenId ?? defaultParticipantId ?? participants[0]?.id ?? 0)
  let amount = $state<number | null>(null)
  let note = $state('')

  const canSubmit = $derived(participantId > 0 && (amount ?? 0) > 0)

  function submit() {
    if (!canSubmit || amount == null) return
    onSubmit(participantId, amount, note.trim())
  }
</script>

<div
  class="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-md"
  onclick={(e) => {
    if (e.target === e.currentTarget) onClose()
  }}
  transition:fade={{ duration: 200 }}
  role="presentation"
>
  <div
    class="w-full max-w-[420px] rounded-t-3xl max-h-[90vh] overflow-y-auto"
    style="background:var(--sk-surface);border:1px solid var(--sk-border)"
    in:fly={{ y: 100, duration: 320, easing: cubicOut }}
    out:fly={{ y: 100, duration: 240 }}
  >
    <div class="w-9 h-1 rounded-full mx-auto mt-3 bg-sk-border"></div>

    <div class="flex items-center justify-between px-5 pt-4 mb-1">
      <h2 class="text-[17px] font-bold flex items-center gap-2">
        <Icon icon={Target} size={18} /> Tambah Kontribusi
      </h2>
      <button
        type="button"
        onclick={onClose}
        class="w-8 h-8 rounded-full flex items-center justify-center border border-sk bg-sk-surface2 text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all"
        aria-label="Tutup"
      >
        <Icon icon={X} size={15} />
      </button>
    </div>
    <p class="px-5 text-xs text-sk-text2 mb-4">Catat uang yang sudah diterima.</p>

    <div class="px-5 pb-4 flex flex-col gap-3.5">
      <div>
        <label for="contributionParticipant" class="sk-label">Dari</label>
        <select
          id="contributionParticipant"
          value={participantId}
          onchange={(e) => (chosenId = Number(e.currentTarget.value))}
          class="sk-input text-sm"
        >
          <option value={0} disabled>Pilih peserta…</option>
          {#each participants as p (p.id)}
            <option value={p.id}>{p.name}</option>
          {/each}
        </select>
      </div>

      <div>
        <label for="contributionAmount" class="sk-label">Nominal</label>
        <MoneyInput
          id="contributionAmount"
          bind:value={amount}
          {currency}
          placeholder="0"
          label="Nominal kontribusi"
          class="text-base font-bold"
        />
      </div>

      <div>
        <label for="contributionNote" class="sk-label">Catatan (opsional)</label>
        <input
          id="contributionNote"
          type="text"
          bind:value={note}
          maxlength={120}
          placeholder="cth. transfer BCA"
          class="sk-input text-sm"
        />
      </div>

      {#if participants.length === 0}
        <p class="text-xs text-sk-text3">Belum ada peserta. Tambah anggota dulu.</p>
      {/if}
    </div>

    <div class="px-5 pt-4 pb-8 border-t border-sk">
      <button
        type="button"
        onclick={submit}
        disabled={!canSubmit}
        class="w-full sk-btn-primary py-3 gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Icon icon={CheckCircle2} size={16} strokeWidth={2} /> Simpan Kontribusi
      </button>
    </div>
  </div>
</div>
