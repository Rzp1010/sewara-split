// Self-check helper murni pengembalian sebagian (features/status/lib/transaksi.js).
// Jalankan: node scripts/cek-status-kurang.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert";

// utils.js memakai ESM + React-free; node tak bisa impor .js ESM langsung di repo
// ini (package.json tanpa "type":"module"), jadi jalankan teksnya apa adanya
// dengan import/export dilucuti — logika asli tetap yang diuji, bukan salinan.
const src = readFileSync(
  new URL("../src/features/status/lib/transaksi.js", import.meta.url),
  "utf8",
)
  .replace(/^import .*$/gm, "")
  .replace(/\bexport function /g, "function ")
  .replace(/\bexport const /g, "const ");

const { kurangTrx, aksesorisTrx } = new Function(
  src + "\nreturn { kurangTrx, aksesorisTrx };",
)();

// aksesoris: gabung terpilih + custom (split koma, trim, dedupe)
assert.deepEqual(
  aksesorisTrx({ printilan: { terpilih: ["Tripod", "Lensa"], custom: "Baterai, Tripod" } }),
  ["Tripod", "Lensa", "Baterai"],
);

// kurang: terima_kurang menetapkan daftar, lengkapi menghapus yang cocok
const trx = {
  riwayatDilayani: [
    { aksi: "serahkan" },
    {
      aksi: "terima_kurang",
      kurang: [
        { aksesoris: false, idBarang: 7, sn: "A1", nama: "Kamera", status: "belum" },
        { aksesoris: false, idBarang: 7, sn: "A2", nama: "Kamera", status: "hilang" },
        { aksesoris: true, idBarang: null, sn: "", nama: "Tripod", status: "belum" },
      ],
    },
  ],
};
assert.equal(kurangTrx(trx).length, 3);
trx.riwayatDilayani.push({
  aksi: "lengkapi",
  kembali: [
    { aksesoris: false, idBarang: 7, sn: "A1", nama: "Kamera" },
    { aksesoris: true, idBarang: null, sn: "", nama: "Tripod" },
  ],
});
assert.deepEqual(
  kurangTrx(trx).map((x) => x.sn || x.nama),
  ["A2"],
);
assert.deepEqual(kurangTrx({}), []);

console.log("cek-status-kurang: OK");
