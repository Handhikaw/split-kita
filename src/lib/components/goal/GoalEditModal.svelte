<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { untrack } from 'svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import MoneyInput from '$lib/components/ui/MoneyInput.svelte'
  import { CheckCircle2, Pencil, X } from 'lucide-svelte'

  interface Props {
    title: string
    /** Minor-int. */
    target: number
    description?: string | null
    currency?: string
    onClose: () => void
    onSubmit: (title: string, target: number, description: string) => void
  }

  let {
    title: initialTitle,
    target: initialTarget,
    description: initialDescription = null,
    currency = 'IDR',
    onClose,
    onSubmit
  }: Props = $props()

  let title = $state(untrack(() => initialTitle))
  let target = $state<number | null>(untrack(() => initialTarget))
  let description = $state(untrack(() => initialDescription ?? ''))

  const canSubmit = $derived(title.trim().length > 0 && (target ?? 0) > 0)

  function submit() {
    if (!canSubmit || target == null) return
    onSubmit(title.trim(), target, description.trim())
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
        <Icon icon={Pencil} size={17} /> Edit Patungan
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
    <p class="px-5 text-xs text-sk-text2 mb-4">Hanya owner yang bisa mengubah ini.</p>

    <div class="px-5 pb-4 flex flex-col gap-3.5">
      <div>
        <label for="goalEditTitle" class="sk-label">Judul</label>
        <input
          id="goalEditTitle"
          type="text"
          bind:value={title}
          maxlength={40}
          class="sk-input text-sm font-bold"
        />
      </div>

      <div>
        <label for="goalEditTarget" class="sk-label">Target Nominal</label>
        <MoneyInput
          id="goalEditTarget"
          bind:value={target}
          {currency}
          placeholder="0"
          label="Target nominal"
          class="text-base font-bold"
        />
      </div>

      <div>
        <label for="goalEditDescription" class="sk-label">Deskripsi</label>
        <textarea
          id="goalEditDescription"
          bind:value={description}
          maxlength={120}
          rows="2"
          class="sk-input text-sm resize-none"
        ></textarea>
      </div>
    </div>

    <div class="px-5 pt-4 pb-8 border-t border-sk">
      <button
        type="button"
        onclick={submit}
        disabled={!canSubmit}
        class="w-full sk-btn-primary py-3 gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Icon icon={CheckCircle2} size={16} strokeWidth={2} /> Simpan Perubahan
      </button>
    </div>
  </div>
</div>
