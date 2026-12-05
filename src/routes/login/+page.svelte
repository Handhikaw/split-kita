<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { env } from '$env/dynamic/public'
  import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { ArrowLeft, LoaderCircle, LogIn, ShieldCheck } from 'lucide-svelte'
  import { getProfile, loginWithGoogle, type UserProfile } from '$lib/identity'

  let buttonEl: HTMLDivElement | undefined = $state()
  let loading = $state(true)
  let submitting = $state(false)
  let error = $state('')
  let profile = $state<UserProfile | null>(null)

  const clientId = env.PUBLIC_GOOGLE_CLIENT_ID ?? ''

  function loadScript(): Promise<void> {
    if (window.google) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-gsi]')
      if (existing) {
        existing.addEventListener('load', () => resolve())
        existing.addEventListener('error', () => reject(new Error('Gagal memuat Google')))
        return
      }
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.dataset.gsi = '1'
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Gagal memuat Google'))
      document.head.appendChild(script)
    })
  }

  async function handleCredential(response: GoogleCredentialResponse) {
    if (!response.credential || submitting) return
    submitting = true
    error = ''
    try {
      const next = await loginWithGoogle(response.credential)
      profile = next
      goto('/dashboard', { replaceState: true })
    } catch (e) {
      error = e instanceof Error ? e.message : 'Login Google gagal'
    } finally {
      submitting = false
    }
  }

  onMount(() => {
    profile = getProfile()
    if (profile?.provider === 'google') {
      goto('/dashboard', { replaceState: true })
      return
    }

    if (!clientId) {
      loading = false
      error = 'PUBLIC_GOOGLE_CLIENT_ID belum diisi.'
      return
    }

    void (async () => {
      try {
        await loadScript()
        // The button container only renders once loading is false, so wait
        // for the DOM flush before reading the bound element.
        loading = false
        await tick()
        if (!window.google) {
          throw new Error('Google Identity Services tidak tersedia')
        }
        if (!buttonEl) {
          throw new Error('Tombol Google gagal disiapkan')
        }
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleCredential
        })
        window.google.accounts.id.renderButton(buttonEl, {
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: 280
        })
      } catch (e) {
        error = e instanceof Error ? e.message : 'Gagal menyiapkan login'
      } finally {
        loading = false
      }
    })()
  })
</script>

<svelte:head>
  <title>SplitKita — Masuk</title>
</svelte:head>

<div class="min-h-dvh pb-16">
  <header class="px-5 pt-12 pb-0 flex items-center justify-between">
    <a
      href="/"
      class="w-9 h-9 flex items-center justify-center rounded-sk-sm border border-sk bg-sk-surface text-sk-text2 hover:border-[#7c6aff] hover:text-[#7c6aff] transition-all no-underline"
      aria-label="Kembali"
    >
      <Icon icon={ArrowLeft} size={18} />
    </a>
    <div class="text-[17px] font-extrabold tracking-tight">
      Split<span class="text-[#7c6aff]">Kita</span>
    </div>
    <ThemeToggle />
  </header>

  <div class="px-5 pt-10 pb-6 text-center animate-fade-up animate-fade-up-1">
    <div class="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center bg-[rgba(124,106,255,0.12)] text-[#7c6aff]">
      <Icon icon={LogIn} size={26} />
    </div>
    <h1 class="text-3xl font-extrabold tracking-tight leading-tight mb-2">
      Masuk dengan Google
    </h1>
    <p class="text-sm text-sk-text2 leading-relaxed max-w-[320px] mx-auto">
      Simpan tagihan ke akun, buka dashboard di device lain, dan amankan aksi penting.
    </p>
  </div>

  <div class="px-5 flex flex-col gap-4">
    <div class="sk-card p-5 flex flex-col items-center gap-3">
      {#if loading}
        <div class="flex items-center gap-2 text-sm text-sk-text2 py-3">
          <Icon icon={LoaderCircle} size={16} class="animate-spin" /> Menyiapkan…
        </div>
      {:else}
        <div bind:this={buttonEl} class="min-h-[44px] flex items-center justify-center"></div>
      {/if}

      {#if submitting}
        <p class="text-xs text-sk-text2 flex items-center gap-1.5">
          <Icon icon={LoaderCircle} size={13} class="animate-spin" /> Memverifikasi akun…
        </p>
      {/if}

      {#if error}
        <p class="text-xs text-red-400 text-center leading-relaxed">{error}</p>
      {/if}
    </div>

    <div class="sk-card p-4 flex items-start gap-2.5">
      <Icon icon={ShieldCheck} size={16} class="text-[#6affd4] flex-shrink-0 mt-0.5" />
      <p class="text-[11px] text-sk-text2 leading-relaxed">
        Data tagihan yang sudah dibuat sebagai tamu tetap tersimpan dan ikut ke akun ini.
        Login tidak otomatis membuat akun Premium.
      </p>
    </div>

    <p class="text-[11px] text-sk-text3 text-center leading-relaxed">
      Dengan masuk, kamu menyetujui penggunaan akun Google hanya untuk identitas
      (nama, email, foto profil).
    </p>
  </div>
</div>
