<script lang="ts">
  import '../app.css'
  import { onMount } from 'svelte'
  import { dev } from '$app/environment'
  import { theme } from '$lib/stores.svelte'
  import { loadSettings } from '$lib/settings.svelte'
  import Toast from '$lib/components/ui/Toast.svelte'

  let { children } = $props()

  onMount(() => {
    theme.init()

    // Tema tersimpan di akun (lintas device). Kalau kosong, pakai lokal.
    void (async () => {
      const settings = await loadSettings()
      if (settings.theme) theme.setMode(settings.theme)
    })()

    // PWA: register the service worker in production builds only.
    if (!dev && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js').catch(() => {
        // Offline support is a progressive enhancement; ignore failures.
      })
    }
  })
</script>

<div class="flex justify-center min-h-dvh" class:dark={theme.isDark} class:light={!theme.isDark}>
  <div class="sk-shell relative">
    {@render children()}
  </div>
</div>

<Toast />
