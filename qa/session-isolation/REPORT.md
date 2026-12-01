# Laporan QA: session antar-role, DWDG’ONE

Tanggal: 1 Desember 2026. Kode: working tree lokal `main` (termasuk perubahan yang belum di-commit).

## Status setelah perbaikan (1 Desember 2026, sore)

**Ketujuh bug dan temuan mode demo sudah diperbaiki di working tree lokal.** Belum di-commit dan belum di-deploy. Bagian di bawahnya adalah hasil uji **sebelum** perbaikan.

| Bug | Perbaikan | Tes |
|-----|-----------|-----|
| 1, 2 | `lib/supabase/account-guard.ts`: tab reload bila akunnya berubah; baca dan simpan ditolak bila token bukan milik akun yang dimuat | R5, R6, R7, R15 |
| 3 | `SignIn.tsx`: layar tunggu untuk person berstatus pending | R11 |
| 4 | `WorkspaceProvider.tsx`: layar error dengan tombol Reload dan Sign out | R13, R19 |
| 5 dan demo | `signOut()` mengosongkan toast, undo, panel, filter, dan riwayat halaman; mode demo mengikuti perubahan akun dari tab lain | R4, D4–D9 |
| 6 | `adoptPerson()`: preferensi orang lain dibuang saat akun berbeda | R10 |
| 7 | `currentWs()`: default ke divisi sendiri | R18 |
| tambahan | `signOut()` menunggu penyimpanan yang masih antre (maksimal 5 detik) sebelum mencabut token | R16 |

Hasil: blackbox 19/19 (jalur asli) dan 10/10 (demo), unit test frontend 58/58, typecheck dan build lulus. Lint masih punya 2 error di `features/resources` (`ResourceRow.tsx:241`, `Tiles.tsx:64`), di luar perubahan ini.

Konsekuensi yang disengaja: tab yang akunnya berubah langsung reload, jadi ketikan yang belum disimpan di tab itu hilang.

---

## Kesimpulan (sebelum perbaikan)

**Belum lolos.** Login, reload, logout, dan ganti akun biasa di satu tab bekerja. Session bertabrakan bila ada lebih dari satu tab, dan ada beberapa bug di layar login.

## Cara uji

- Blackbox dengan Playwright (Chrome), viewport desktop 1440×900.
- `demo-roles.mjs`: mode demo, login per role (Admin, Member, VP, President, Director HR/EE/MCIT/FnL/Consulting, Pending).
- `auth-sessions.mjs`: jalur login Supabase asli di browser, dengan backend tiruan (`qa-fake.invalid`). Database asli tidak disentuh.
- Test yang sudah ada: frontend 58/58, server 2.368/2.368, database 31/31 lulus.

## Bug di jalur login asli (berdampak ke website)

| # | Tingkat | Bug | Cara memunculkan | Tes |
|---|---------|-----|------------------|-----|
| 1 | Kritis | **Dua tab tertukar akun.** Tab lama tetap menampilkan akun A, tetapi request memakai token akun B. Data yang ditulis di tab lama terkirim sebagai B dengan isi milik A. | Tab 1 login Mahdy. Tab 2 logout lalu login Salsa. Di tab 1 tambah task: terkirim dengan token Salsa, `owner = mahdy`. | R6, R7 |
| 2 | Tinggi | **Logout di satu tab tidak menutup tab lain.** Workspace tetap terbaca di layar. | Buka dua tab, logout di salah satunya. | R5 |
| 3 | Tinggi | **Member baru (pending) kembali ke form login** tanpa pesan menunggu persetujuan dan tanpa tombol keluar, padahal token tersimpan. | Login dengan akun berstatus `pending`. | R11 |
| 4 | Sedang | **Error server sesaat tampak seperti logout.** Form login muncul walau session masih ada. | `link_current_user` gagal 500 saat reload. | R13 |
| 5 | Sedang | **Toast “Task added · Undo” masih ada di layar login** setelah logout. | Tambah task, langsung logout. | R4 |
| 6 | Rendah | **Pengaturan “Release preview” milik Admin terbawa ke akun berikutnya** bila session berakhir tanpa tombol Sign out. Oversight tetap menolak member. | Admin menyalakan preview, session dicabut, Member login di browser yang sama. | R10 |
| 7 | Rendah | **Admin SnG mendarat di workspace EE** setelah login pertama, bukan divisinya. | Terlihat di `shots/R6-tabA-after-account-switch.png`. Penyebab: `ws` tidak diisi di jalur asli. | pengamatan |

Catatan bug 1: menurut `database/policies/RLS_RULES.md`, member boleh menulis task di divisinya, jadi tulisan tadi kemungkinan diterima database asli. Ini belum diuji ke database asli. Arah sebaliknya juga berlaku: tab member akan memakai token Admin bila Admin login di tab lain.

## Bug yang hanya muncul di mode demo

Di jalur asli, login me-reload halaman sehingga hal berikut tidak terbawa (R3 lulus). Di mode demo semuanya terbawa:

- Ctrl+Z akun berikutnya membatalkan perubahan akun sebelumnya: Mahdy menghapus task buatan Salsa (D4).
- Tombol Previous page membawa akun berikutnya ke halaman akun sebelumnya (D6).
- Teks pencarian project terbawa (D7).
- Tab lama menimpa akun tab lain setelah reload (D8, D9).
- Toast Undo di layar login (D5, sama dengan bug 5).

## Yang lulus

- Login bertahan setelah reload (R1).
- Logout menghapus token; tombol Back browser tidak membuka workspace lagi (R2, D3).
- Logout tetap berlaku walau request logout ke server gagal (R8).
- Session yang dicabut kembali ke layar login saat reload (R9).
- Akun paused diblokir dan bisa ganti akun (R12).
- Setiap role demo login dan logout tanpa membawa identitas; bagian Admin hanya untuk Admin (D1). Pending demo melihat layar tunggu (D2).
- Tidak ada error JavaScript yang tidak tertangkap (D10, R14).

## Saran perbaikan

1. **Bug 1 dan 2:** pasang `supabase().auth.onAuthStateChange`; bila terjadi `SIGNED_OUT` atau user id berbeda dari yang dimuat, panggil `window.location.reload()`.
2. **Bug 3:** tampilkan layar “You’re almost in” bila `me.status === 'pending'`, bukan hanya dari `session.waiting` (`SignIn.tsx`).
3. **Bug 4:** di `WorkspaceProvider.tsx`, bedakan “tidak ada session” dari “gagal memuat”; yang kedua menampilkan pesan error.
4. **Bug 5 dan temuan demo:** `signOut()` di `session.ts` juga mengosongkan toast, history undo, `uiStore`, dan `pageHistory`.
5. **Bug 6 dan 7:** bila person yang tertaut berbeda dari `session.me`, buang `preview` dan isi `ws` dengan divisinya.

## Perlu diketahui (bukan bug)

Logout memakai scope `global` (bawaan Supabase): keluar di laptop juga mencabut session di HP. Ubah ke `signOut({ scope: 'local' })` bila itu tidak diinginkan.

## Belum diuji

Database Supabase asli dan aturan RLS-nya secara langsung, website yang sudah di-deploy, login Google, mode data `bff` di browser, tampilan HP, serta tampilan Compact dan Simple.

## Menjalankan ulang

```bash
# di folder frontend, dua terminal
npx vite --mode demo --port 5199
VITE_DEMO_MODE=false VITE_DATA_MODE=supabase VITE_SUPABASE_URL=https://qa-fake.invalid VITE_SUPABASE_PUBLISHABLE_KEY=qa-fake-key npx vite --port 5198

# di root repo
node qa/session-isolation/demo-roles.mjs
node qa/session-isolation/auth-sessions.mjs
```
