// Self-check helper murni ketersediaan S/N (features/inventory/lib/sn.js).
// Jalankan: node scripts/cek-stok-sn.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert";

// Modul sumber tak punya impor; jalankan teksnya apa adanya dengan export
// dilucuti supaya yang diuji logika asli, bukan salinan.
const src = readFileSync(
  new URL("../src/features/inventory/lib/sn.js", import.meta.url),
  "utf8",
).replace(/\bexport function /g, "function ");

const { snsBebasPerPeriode, bebasJumlahPerPeriode } = new Function(
  src + "\nreturn { snsBebasPerPeriode, bebasJumlahPerPeriode };",
)();

const inv = [
  { id: 1, sns: ["A", "B", "C"] },
  { id: 2, sns: ["X"] },
];
const trx = [
  {
    id: 10,
    status: "Disewa",
    waktu_ambil_rencana: "2026-01-01T00:00:00Z",
    waktu_kembali_rencana: "2026-01-05T00:00:00Z",
    items: [{ ref: { jenis: "satuan" }, idBarang: 1, sn: "A", qty: 1 }],
  },
];
const masuk = ["2026-01-02T00:00:00Z", "2026-01-03T00:00:00Z"];
const lewat = ["2026-02-01T00:00:00Z", "2026-02-02T00:00:00Z"];

// S/N yang sedang keluar pada periode bertumpuk tidak ditawarkan.
assert.deepEqual(snsBebasPerPeriode(inv, trx, 1, ...masuk), ["B", "C"]);
// Periode tidak bertumpuk: semua unit bebas.
assert.deepEqual(snsBebasPerPeriode(inv, trx, 1, ...lewat), ["A", "B", "C"]);
// Transaksi sendiri dikecualikan saat menghitung ulang.
assert.deepEqual(snsBebasPerPeriode(inv, trx, 1, ...masuk, 10), ["A", "B", "C"]);

// Jumlah unit: total 3, terpakai 1 (S/N terpasang) => sisa 2.
assert.equal(
  bebasJumlahPerPeriode(inv, trx, { jenis: "satuan", id: 1 }, ...masuk),
  2,
);
// Booking tanpa S/N tetap mengurangi stok sebesar qty.
const tanpaSN = [
  {
    id: 11,
    status: "Booking",
    waktu_ambil_rencana: "2026-01-01T00:00:00Z",
    waktu_kembali_rencana: "2026-01-05T00:00:00Z",
    items: [{ ref: { jenis: "satuan" }, idBarang: 1, qty: 2 }],
  },
];
assert.equal(
  bebasJumlahPerPeriode(inv, tanpaSN, { jenis: "satuan", id: 1 }, ...masuk),
  1,
);
// Bundling dibatasi komponen paling sempit (1 unit id 2).
assert.equal(
  bebasJumlahPerPeriode(
    inv,
    trx,
    { jenis: "bundling", komponen: [{ idBarang: 1, qty: 1 }, { idBarang: 2, qty: 1 }] },
    ...lewat,
  ),
  1,
);

console.log("cek-stok-sn: OK");