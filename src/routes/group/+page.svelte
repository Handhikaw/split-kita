<script lang="ts">
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'

  // Daftar group bill sekarang ada di dashboard terfilter.
  onMount(() => {
    goto('/dashboard?kind=group', { replaceState: true })
  })
</script>

<div class="min-h-dvh flex items-center justify-center">
  <p class="text-sm text-sk-text2">Mengalihkan…</p>
</div>
