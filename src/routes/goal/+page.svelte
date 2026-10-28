<script lang="ts">
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'

  // Belum ada halaman daftar patungan; arahkan ke beranda.
  onMount(() => {
    goto('/', { replaceState: true })
  })
</script>

<div class="min-h-dvh flex items-center justify-center">
  <p class="text-sm text-sk-text2">Mengalihkan…</p>
</div>
