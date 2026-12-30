<script lang="ts">
  import ThemeToggle from '$lib/components/ui/ThemeToggle.svelte'
  import Icon from '$lib/components/ui/Icon.svelte'
  import { ArrowLeft, Check, Sparkles, X } from 'lucide-svelte'
</script>

<svelte:head>
  <title>SplitKita — Upgrade Pro</title>
</svelte:head>

<div class="min-h-dvh pb-16">
  <header class="px-5 pt-12 pb-0 flex items-center justify-between">
    <a
      href="/dashboard"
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

  <div class="px-5 pt-8 pb-6 text-center animate-fade-up animate-fade-up-1">
    <div class="sk-tag sk-tag-violet uppercase tracking-[2px] text-[11px] mb-3 inline-flex">
      <Icon icon={Sparkles} size={11} /> Pro
    </div>
    <h1 class="text-3xl font-extrabold tracking-tight leading-tight mb-2">
      Buka semua batas,<br /><span class="gradient-text-violet">sekali bayar.</span>
    </h1>
    <p class="text-sm text-sk-text2 leading-relaxed">
      Hapus batas waktu, peserta, dan transaksi. Data tersimpan selamanya.
    </p>
  </div>

  <div class="px-5 flex flex-col gap-4">
    <div class="sk-card p-5">
      <div class="text-sm font-bold mb-3">Gratis</div>
      <ul class="flex flex-col gap-2 text-xs text-sk-text2">
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Group bill aktif 2 hari</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Maks. 5 peserta</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Maks. 15 transaksi (group)</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Patungan aktif 1 bulan</li>
        <li class="flex items-center gap-2 text-sk-text3"><Icon icon={X} size={13} /> Data permanen & tanpa batas</li>
      </ul>
    </div>

    <div
      class="sk-card p-5 relative overflow-hidden border-[rgba(124,106,255,0.4)]"
      style="background:linear-gradient(135deg,rgba(124,106,255,0.10),rgba(255,106,142,0.06))"
    >
      <div class="sk-tag sk-tag-violet absolute top-4 right-4"><Icon icon={Sparkles} size={11} /> PRO</div>
      <div class="text-sm font-bold mb-3">Pro</div>
      <ul class="flex flex-col gap-2 text-xs text-sk-text2">
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Tanpa batas waktu & peserta</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Transaksi tak terbatas</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Data tersimpan selamanya</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Export PDF/CSV & grafik analitik</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Default currency & favorit config</li>
        <li class="flex items-center gap-2"><Icon icon={Check} size={13} class="text-[#6affd4]" /> Tanpa iklan</li>
      </ul>
    </div>

    <div class="sk-card p-4 mt-1">
      <div class="text-sm font-bold mb-1">Pembayaran segera hadir</div>
      <p class="text-xs text-sk-text2 leading-relaxed">
        Payment gateway belum aktif. Untuk early access / aktivasi manual, hubungi admin
        SplitKita. Akun yang sudah berstatus Pro otomatis membuka semua batas di atas.
      </p>
    </div>

    <a href="/create" class="sk-btn-primary justify-center py-3 no-underline">
      Kembali buat tagihan
    </a>
  </div>
</div>
