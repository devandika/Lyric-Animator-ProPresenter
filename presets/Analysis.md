# Analisis Preset: ProPresenter Animator Lyric vs VanoWorship

Dibuat: 12 Desember 2026

## File yang dianalisis

| File | Isi |
|---|---|
| `D:\Animasi lirik gemini\presets\20-essential-text-animations-enchanted-media.json` | Preset milik app **ProPresenter Animator Lyric** (20 animasi) |
| `C:\Users\WORKPLUS\Downloads\VanoWorship-animation-presets.json` | Hasil ekstraksi preset **VanoWorship** (keyframe + easing) |
| `D:\Animasi lirik gemini\presets\vano-presets-adapted.json` | Hasil konversi VanoWorship ke bentuk schema app kamu (83 animasi) |

---

## 1. Schema preset milik app kamu

### Struktur atas

```json
{
  "pack": "20 Essential Text Animations - Enchanted Media",
  "version": "1.1.0",
  "animations": []
}
```

| Field | Wajib | Keterangan |
|---|---|---|
| `pack` | Ya | Nama pack |
| `version` | Ya | Versi pack (string) |
| `animations` | Ya | Array preset |

### Satu objek animasi

| Field | Wajib | Nilai / keterangan |
|---|---|---|
| `id` | Ya | String unik; dinormalisasi app jadi lowercase `a-z0-9-_` |
| `name` | Ya | Nama tampilan |
| `target` | Ya | `per-character`, `per-word`, `per-line`, `whole` |
| `category` | Tidak | Hanya untuk pengelompokan |
| `staggerMode` | Tidak | `center-out`, `random`, `edges-in` |
| `customRenderer` | Tidak | Renderer khusus app (contoh: `enchanted-accordion`) |
| `maskClip` | Tidak | `true` = tiap unit di-clip ke kotak barisnya |
| `enter` | Ya | Blok animasi masuk |
| `exit` | Ya | Blok animasi keluar |

### Blok `enter` / `exit`

| Field | Wajib | Keterangan |
|---|---|---|
| `durationMs` | Ya | Durasi; app membatasi 100–5000 ms |
| `staggerMs` | Ya | Jeda antar unit |
| `easing` | Ya | Array 4 angka cubic-bezier `[x1, y1, x2, y2]` |
| `from` | Ya | State awal |
| `to` | Ya | State akhir |

### Field di dalam `from` / `to`

| Field | Satuan | Keterangan |
|---|---|---|
| `opacity` | 0–1 | Transparansi |
| `x` | px atau `"%"` | Geser horizontal |
| `y` | px atau `"%"` | Geser vertikal |
| `scale` | angka | Skala seragam |
| `scaleX` | angka | Skala horizontal |
| `scaleY` | angka | Skala vertikal |
| `rotate` | derajat | Rotasi 2D (Z) |
| `rotateY` | derajat | Rotasi 3D sumbu Y |
| `origin` | string CSS | Titik transform, contoh `50% 100%` |
| `blur` | px | Blur CSS |

### Statistik preset kamu

- Jumlah preset: **20**
- Target: **13 per-character, 6 per-line, 1 whole**
- Durasi: **400–880 ms**
- Stagger: **0–100 ms**
- Easing: **-0.56 sampai 1.56** (boleh overshoot)
- Preset dengan `customRenderer`: **14**
- Preset dengan `staggerMode`: **6**
- Preset dengan `maskClip`: **4**
- Setiap preset **wajib punya enter dan exit**
- Hanya **from/to**, tidak ada keyframe tengah

---

## 2. Schema / data VanoWorship

VanoWorship tidak menyimpan preset dalam satu file JSON. Presetnya hardcoded di bundle JS, sedangkan keyframe ada di bundle CSS yang ditanam di dalam aplikasi.

### Katalog yang ditemukan

| Kategori | Jumlah |
|---|---|
| Entrance | 32 (31 selain `None`) |
| Exit | 53 (52 selain `None`) |
| Camera | 10 |
| Camera dolly | 6 (5 selain `None`) |
| Graphics | 22 |
| Blok `@keyframes` | 124 |

### Bentuk data satu preset Vano

| Data | Contoh |
|---|---|
| Nama | `Cinematic Blur In` |
| Slug / class CSS | `lyric-cinematic-blur-in` |
| Keyframe | `0% { filter: blur(5px); opacity: 0 }` |
| Easing masuk | `cubic-bezier(.16,1,.3,1)` |
| Easing keluar | `cubic-bezier(.45,0,.55,1)` |
| Flag blur | `blurPx: 5` |
| Flag perilaku | `smooth`, `spring`, `clear`, `reverseOnExit`, `focus` |
| Exit class | `lyric-*-out` atau class khusus |

### Yang tidak dimiliki preset Vano

- `durationMs` per preset
- `staggerMs` per preset
- `target` per-character / per-line
- Pasangan enter + exit dalam satu objek
- Format array easing (masih string CSS)

Durasi dan stagger di Vano diatur di level layer, bukan di preset. Nilai default runtime sekitar 1,5 detik.

### Easing yang dipakai Vano

| Kondisi | Easing |
|---|---|
| Default lyric | `cubic-bezier(.23,1,.32,1)` |
| Smooth | `ease-out` |
| Spring / optical in | `cubic-bezier(.16,1,.3,1)` |
| Optical out | `cubic-bezier(.45,0,.55,1)` |
| Top Center Fade masuk | `cubic-bezier(.42,0,.58,1)` |
| Top Center Fade keluar | `cubic-bezier(.4,0,.2,1)` |
| Random Soft Fade masuk | `cubic-bezier(.37,0,.2,1)` |
| 3D Quantum Fly-By | `linear` |
| Digital Typewriter Strike | `steps(6,end)` |
| Exit default | `ease-in-out` |

### Efek yang dipakai Vano

- `clip-path` untuk wipe, reveal, curtain, iris
- Mask CSS: `--mask-spread`, `--mask-dissolve`
- Transform 3D: `translateZ`, `rotateX`, `rotateY`, `rotate3d`, `perspective`
- `skew` dan `skewX`
- `filter: blur(...)` dengan variable `--blur-peak`
- Keyframe multi-stop untuk bounce, overshoot, settle
- Exit dengan arah `reverse`
- CSS variable runtime: `--spread-x`, `--spread-y`, `--tilt-x`, `--tilt-y`, `--lyric-turn`

---

## 3. Perbedaan utama

| Aspek | Preset kamu | Preset VanoWorship |
|---|---|---|
| Bentuk | Pack JSON siap impor | Katalog hardcoded + CSS keyframes |
| Jumlah | 20 animasi | 31 entrance, 52 exit, 10 camera, 5 dolly, 22 graphics |
| Satu preset | Enter + exit lengkap | Entrance dan exit terpisah |
| Timing | `durationMs` + `staggerMs` tersimpan | Tidak tersimpan di preset |
| Easing | Array 4 angka | String CSS |
| Target | `per-character` / `per-line` / `whole` | Tidak ada |
| Keyframe | Hanya awal dan akhir (`from`/`to`) | Multi-stop (0%, 22%, 38%, 55%, 82%, dst.) |
| Satuan | px, `%`, angka | `em`, `cqw`, `cqh`, `%`, px, 3D |
| Efek | Transform dasar + blur | Transform dasar, blur, clip-path, mask, 3D, skew |
| Renderer khusus | `customRenderer` (14 preset) | Tidak ada |
| Stagger mode | `center-out`, `random`, `edges-in` | Tidak ada |
| Mask clip | Ada (4 preset) | Tidak ada di schema, tapi Vano punya mask CSS |
| Kategori tambahan | Tidak ada | Camera, dolly, graphics |

---

## 4. Perbedaan nilai secara detail

### Preset kamu

- `opacity`: 0–1
- `x` / `y`: angka px atau string persen
- `scale`, `scaleX`, `scaleY`: angka
- `rotate`, `rotateY`: derajat
- `blur`: px
- `origin`: string CSS
- Easing: angka, termasuk di luar 0–1 untuk overshoot
- Durasi dan stagger sudah pasti per preset

### Preset Vano

- `opacity`: 0–1
- Posisi: `em`, `%`, `cqw`, `cqh`
- Skala: angka, kadang `scaleX`/`scaleY` terpisah
- Rotasi: `rotate`, `rotateX`, `rotateY`, `rotate3d`
- Kedalaman: `translateZ`, `perspective`
- Blur: px atau `var(--blur-peak)`
- Banyak nilai tidak bisa dihitung statis karena memakai CSS variable
- Easing masih berupa rumus CSS
- Tidak ada durasi/stagger

---

## 5. Contoh perbandingan satu animasi

### Slide Up

| | Preset kamu | VanoWorship |
|---|---|---|
| Data | `from: { y: 12, opacity: 0 }`, `to: { y: 0, opacity: 1 }` | `0% { transform: translateY(.45em); opacity: 0 }` |
| Durasi | Tersimpan, misal 700 ms | Tidak tersimpan |
| Easing | `[0.22, 1, 0.36, 1]` | `cubic-bezier(.23,1,.32,1)` |
| Stagger | Tersimpan, misal 24 ms | Diatur layer |
| Keyframe tengah | Tidak ada | Ada jika preset membutuhkan bounce |

### Top Center Fade

| | Preset kamu | VanoWorship |
|---|---|---|
| Opacity | Bisa | Bisa |
| Mask | Tidak didukung | `--mask-spread: 0% → 170%` dan `--mask-dissolve` |
| Exit | Harus ditulis manual | Punya class exit sendiri |

---

## 6. Hal yang tidak bisa dipetakan 1:1

Efek Vano berikut tidak punya field padanannya di schema app kamu:

- `clip-path` (wipe, reveal, curtain, iris)
- `maskSpread` / `maskDissolve`
- `translateZ` dan `perspective`
- `rotateX`
- `skewX` / `skewY`
- Spring physics
- `steps(6,end)`

Pada file hasil konversi, nilai-nilai itu tetap disimpan sebagai field tambahan:

- `clipPath`
- `maskSpread`
- `maskDissolve`
- `z`
- `rotateX`
- `skewX`
- `skewY`
- `perspective`
- `rotateYVar`

App kamu akan mengabaikan field yang tidak dikenali, jadi tetap aman. Efek yang hilang ditandai di `vano.lossy` dan `lossyPresets`.

---

## 7. Ringkasan hasil konversi

File: `D:\Animasi lirik gemini\presets\vano-presets-adapted.json`

| Bagian | Jumlah |
|---|---|
| Animasi hasil konversi | 83 |
| — Entrance | 31 |
| — Exit | 52 |
| Camera | 10 |
| Dolly | 5 |
| Graphics | 22 |
| Raw keyframes | 124 |
| Preset 100% native schema kamu | 41 |
| Preset memakai efek tambahan | 42 |

### Default yang dipakai saat konversi

| Parameter | Nilai |
|---|---|
| Durasi masuk | 700 ms |
| Durasi keluar | 460 ms |
| Stagger per-character | 30 ms |
| Stagger per-line | 90 ms |
| Konversi `em` | 32 px per `em` |
| Keyframe tengah | Disimpan di `extraKeyframes` |

### Aturan konversi

1. `from` diambil dari keyframe `0%` / `from`.
2. `to` diambil dari keyframe `to` / `100%`.
3. Kalau salah satu ujung tidak ada, dipakai state netral CSS.
4. Keyframe antara disimpan di `extraKeyframes`.
5. `var(--blur-peak)` diganti dengan `blurPx` preset.
6. Exit Vano yang `direction: reverse` dibalik, kecuali sudah punya keyframe `-out` sendiri.
7. Tiap entrance diberi exit (dari preset exit Vano yang namanya sama, atau fade-out).
8. Tiap exit diberi enter netral.
9. `em` dikonversi ke px, `cqw`/`cqh` jadi persen.

---

## 8. Kesimpulan

- **Preset kamu** adalah data final: timing, target, stagger, easing, dan pasangan enter/exit sudah lengkap.
- **Preset Vano** adalah data visual mentah: keyframe, easing CSS, class, dan flag efek, tanpa timing/target.
- Preset kamu lebih **siap pakai**; preset Vano lebih **kaya secara visual**.
- Konversi tidak bisa 100% identik karena schema kamu tidak punya clip-path, mask, 3D depth, dan skew.
- Hasil konversi menyimpan semua data asli supaya tetap bisa dipakai sebagai referensi atau diolah lagi.
