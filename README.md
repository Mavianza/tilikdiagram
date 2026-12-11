# TilikDiagram

Pemeriksa tata letak offline untuk berkas Draw.io. Gunakan saat diagram kelas, ERD, atau diagram alur mulai padat dan kamu perlu menemukan pasangan elemen yang patut diperiksa.

## Cara mencoba

1. Ekstrak ZIP dan buka `index.html` di Chrome atau Edge versi modern. Aplikasi bisa digunakan langsung tanpa server atau instalasi paket.
2. Klik **Muat contoh** atau pilih **Buka diagram** untuk membaca berkas `.drawio` atau `.xml` UTF-8.
3. Pilih halaman. Klik temuan untuk memusatkan pratinjau dan menyorot konteksnya. Gunakan **Pas layar** untuk melihat seluruh diagram lagi.
4. Pilih jenis temuan jika perlu, lalu pilih **Unduh CSV**. Ekspor berisi jenis, ID, label, dan rincian temuan yang sedang ditampilkan.

![TilikDiagram menyorot segmen rute yang melintasi Panel peninjauan pada contoh sintetis](docs/hasil.webp)

## Yang diperiksa

| Temuan | Kriteria |
| --- | --- |
| Kotak bertumpuk | Dua kotak pembatas beririsan dengan luas positif, di luar hubungan induk–anak. |
| Segmen menembus kotak | Segmen di antara titik rute yang tersimpan melewati bagian dalam kotak lain. Kotak terminal dan hierarkinya dikecualikan. |
| Ujung tanpa acuan | Konektor merujuk ID yang hilang, atau memiliki ujung tanpa ID maupun koordinat titik bebas. |

Pada halaman contoh **Pengumpulan tugas**, aplikasi menemukan irisan **38 × 43 satuan diagram** antara *Unggah tugas* dan *Validasi unggahan*, jalur tersimpan *Alur dokumen* yang melintasi *Panel peninjauan*, dan konektor *Pemeriksaan lanjutan* yang merujuk ID `review` yang tidak ada. Halaman kedua memberi contoh dengan nol temuan.

## Jaminan dan batasan

**Dua kotak yang hanya bertemu di sisi atau sudut tidak ditandai bertumpuk.** Segmen yang hanya menyentuh batas juga tidak ditandai menembus. Pada pembacaan berkas, aplikasi mengurai model, menghitung temuan, lalu mengganti tampilan dalam satu langkah. Berkas atau halaman yang gagal dibaca menampilkan pesan kesalahan sambil menjaga hasil terakhir yang berhasil.

Parser membaca `mxGraphModel` langsung dan halaman `mxfile` biasa atau terkompresi. Untuk halaman terkompresi, aplikasi membuka Base64, menjalankan raw DEFLATE melalui `DecompressionStream`, lalu mendekode URI menjadi XML. Posisi kotak absolut dijumlahkan sepanjang hierarki induk. [Referensi format Draw.io](https://www.drawio.com/docs/reference/diagram-generation/) · [Referensi mxGeometry](https://jgraph.github.io/mxgraph/java/docs/com/mxgraph/model/mxGeometry.html)

Pratinjau memakai kotak pembatas dan jalur perkiraan. Audit lintasan menggunakan titik bebas serta *waypoint* yang tersimpan sebagai pasangan segmen. Jalur hasil perutean otomatis, rotasi, posisi relatif, dan kecocokan teks dengan ukuran kotak berada di luar cakupan pemeriksaan. Untuk ekspor ulang sebagai XML biasa, Draw.io menyediakan opsi mematikan **Compressed** pada dialog ekspor XML. [Panduan ekspor XML Draw.io](https://www.drawio.com/docs/manual/export/export-to-xml/)

Batas per berkas adalah 4 MiB dan 20 halaman. Halaman terkompresi memiliki batas hasil dekompresi 2 MiB sebelum dekode URI. Satu halaman mendukung hingga 1.500 sel XML, 450 kotak yang diperiksa, 3.600 *waypoint*, dan 2.500 temuan. Berkas dibaca di memori browser. Simpan CSV bila perlu membawa catatan tinjauan ke sesi berikutnya.

## Struktur proyek

| Bagian | Tanggung jawab |
| --- | --- |
| `src/format.js` | Pembacaan XML, dekompresi, validasi, serta posisi elemen |
| `src/audit.js` | Uji irisan, uji segmen, ujung konektor, dan ekspor CSV |
| `src/preview.js` | Pratinjau Canvas, pembesaran, dan sorotan |
| `src/app.js`, `index.html`, `style.css` | Impor, pemilihan halaman, filter, dan tampilan |
| `src/sample.js` | Dua halaman sintetis |
| `tests/` | Tes mesin dan integrasi browser |

## Pengujian

Jalankan dari folder proyek. Node.js dan Playwright hanya diperlukan untuk reproduksi tes.

```sh
node --test tests/audit.test.cjs
python -m pip install -r requirements-test.txt
python -m playwright install chromium
python -B tests/browser.py
```

Pada 12 Desember 2026, **8 tes mesin** dan **3 tes Chromium di Linux** lulus. Pengujian mencakup sisi dan sudut yang bersentuhan, lintasan tersimpan, file terkompresi, posisi anak dalam grup, pergantian halaman, ekspor terfilter, kegagalan impor, dan tampilan hingga lebar 320 piksel. Tes browser dijalankan dengan koneksi jaringan dimatikan.
