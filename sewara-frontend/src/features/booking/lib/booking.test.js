import test from "node:test";
import assert from "node:assert/strict";
import { hitungDiskonMurni } from "./diskon.js";
import { toggleJaminan, TANPA_JAMINAN } from "./jaminan.js";
import {
  bangunIndeks,
  snsBebasIdx,
  snsTerpakaiIdx,
  pisahSN,
  batasAmbilMundur,
} from "./stok.js";
import { filterTime, lewatJamTutup } from "./jam.js";
import {
  cariBookingSama,
  susunItems,
  susunTransaksiBooking,
  susunMergeTarget,
} from "./susun.js";

test("toggleJaminan: Tanpa Jaminan eksklusif", () => {
  assert.deepEqual(toggleJaminan(["E-KTP"], TANPA_JAMINAN), [TANPA_JAMINAN]);
  assert.deepEqual(toggleJaminan([TANPA_JAMINAN], TANPA_JAMINAN), []);
  assert.deepEqual(toggleJaminan([TANPA_JAMINAN], "SIM"), ["SIM"]);
  assert.deepEqual(toggleJaminan(["E-KTP"], "SIM"), ["E-KTP", "SIM"]);
  assert.deepEqual(toggleJaminan(["E-KTP", "SIM"], "E-KTP"), ["SIM"]);
});

test("hitungDiskonMurni: member tier durasi menang atas fixed", () => {
  const r = hitungDiskonMurni(100000, {
    member: {
      status: "aktif",
      diskon_persen: 5,
      diskon_durasi_aturan: [{ min_hari: 3, persentase: 10 }],
    },
    totalJam: 72,
    aturanDiskon: { maksPersen: 100 },
  });
  assert.equal(r.diskonMember, 10000);
  assert.equal(r.biayaAkhir, 90000);
  assert.equal(r.sumberDiskon, "durasi ≥3 hari");
});

test("hitungDiskonMurni: promo kedaluwarsa/kuota habis tidak dipakai", () => {
  const promo = { status: "aktif", diskon_persen: 20, berlaku_sampai: "2020-01-01" };
  assert.equal(hitungDiskonMurni(100000, { promo }).diskonPromo, 0);
  const habis = { status: "aktif", diskon_persen: 20, kuota: 1, terpakai: 1 };
  assert.equal(hitungDiskonMurni(100000, { promo: habis }).diskonPromo, 0);
  const aktif = { status: "aktif", diskon_persen: 20 };
  assert.equal(hitungDiskonMurni(100000, { promo: aktif }).diskonPromo, 20000);
});

test("hitungDiskonMurni: cap persen dan diskon custom", () => {
  const r = hitungDiskonMurni(100000, {
    member: { status: "aktif", diskon_persen: 50 },
    aturanDiskon: { stack: "terbesar", maksPersen: 10 },
  });
  assert.equal(r.totalDiskon, 10000);
  const c = hitungDiskonMurni(100000, {
    aturanDiskon: { maksPersen: 100 },
    diskonCustomInput: "15000",
    diskonCustomTipe: "nominal",
  });
  assert.equal(c.biayaAkhir, 85000);
  const p = hitungDiskonMurni(100000, {
    aturanDiskon: { maksPersen: 100 },
    diskonCustomInput: "10",
    diskonCustomTipe: "%",
  });
  assert.equal(p.biayaAkhir, 90000);
});

test("hitungDiskonMurni: fitur mati = tanpa diskon", () => {
  const r = hitungDiskonMurni(50000, {
    fiturMemberPromo: false,
    member: { status: "aktif", diskon_persen: 50 },
  });
  assert.equal(r.totalDiskon, 0);
  assert.equal(r.biayaAkhir, 50000);
});

test("stok: indeks S/N per periode, kecualiId, dan unit Disewa berjalan", () => {
  const trx = [
    {
      id: 1,
      status: "Disewa",
      waktu_ambil_rencana: "2026-01-01T10:00:00Z",
      waktu_kembali_rencana: "2026-01-02T10:00:00Z",
      items: [{ idBarang: 7, ref: { jenis: "satuan" }, sn: "A, B" }],
    },
  ];
  const inv = [{ id: 7, sns: ["A", "B", "C"] }];
  const indeks = bangunIndeks(trx, inv);

  assert.deepEqual(pisahSN(" A , B ,"), ["A", "B"]);
  assert.deepEqual(snsBebasIdx(indeks, 7, "2026-01-01T12:00:00Z", "2026-01-01T13:00:00Z"), ["C"]);
  assert.deepEqual(snsBebasIdx(indeks, 7, "2026-01-01T12:00:00Z", "2026-01-01T13:00:00Z", 1), ["A", "B", "C"]);
  assert.deepEqual(snsBebasIdx(indeks, 7, "2026-01-05T12:00:00Z", "2026-01-05T13:00:00Z"), ["A", "B", "C"]);
  assert.deepEqual(snsTerpakaiIdx(indeks, 7, "2026-01-01T12:00:00Z", "2026-01-01T13:00:00Z"), ["A", "B"]);
});

test("batasAmbilMundur: floor 30 menit dikurangi satu slot", () => {
  assert.equal(
    batasAmbilMundur(new Date(2026, 0, 1, 15, 10).getTime()).getMinutes(),
    30,
  );
  assert.equal(
    batasAmbilMundur(new Date(2026, 0, 1, 15, 40).getTime()).getHours(),
    15,
  );
});
test("filterTime/lewatJamTutup: batas mundur + jam buka-tutup", () => {
  const besok = new Date();
  besok.setDate(besok.getDate() + 2);
  besok.setHours(10, 0, 0, 0);
  assert.equal(filterTime(besok, { mode: "buka_tutup", buka: 6, tutup: 22 }), true);
  assert.equal(filterTime(besok, { mode: "buka_tutup", buka: 12, tutup: 22 }), false);
  assert.equal(filterTime(besok, { mode: "bebas", buka: 12, tutup: 22 }), true);

  const lampau = new Date(Date.now() - 2 * 3600 * 1000);
  assert.equal(filterTime(lampau, { mode: "bebas", buka: 0, tutup: 24 }), false);

  const jam23 = new Date(besok);
  jam23.setHours(23, 0, 0, 0);
  assert.equal(lewatJamTutup(jam23, { mode: "buka_tutup", tutup: 22 }), true);
  assert.equal(lewatJamTutup(besok, { mode: "buka_tutup", tutup: 22 }), false);
  assert.equal(lewatJamTutup(jam23, { mode: "bebas", tutup: 22 }), false);
  assert.equal(lewatJamTutup(null, { mode: "buka_tutup", tutup: 22 }), false);
});

test("susunItems: item custom dinormalkan, item biasa disalin", () => {
  const hasil = susunItems([
    { idBarang: 5, ref: { nama: "Tripod" }, qty: 2, sn: "A" },
    { custom: true, ref: { nama: "Jasa" }, hargaSatuan: 50000, qty: 1 },
  ]);
  assert.equal(hasil[0].idBarang, 5);
  assert.equal(hasil[1].idBarang, null);
  assert.equal(hasil[1].nama, "Jasa");
  assert.equal(hasil[1].jenis, "custom");
  assert.equal(hasil[1].subtotal, 50000);
  assert.equal(hasil[1].ref.jenis, "custom");
});

test("cariBookingSama: jaminan tanpa urutan, id terbaru, status dihormati", () => {
  const dasar = {
    penyewa: "A",
    hp_penyewa: "081",
    alamat_penyewa: "-",
    waktu_ambil_rencana: "T1",
    waktu_kembali_rencana: "T2",
  };
  const daftar = [
    { ...dasar, id: 1, status: "Booking", jaminan_sewa: ["SIM", "E-KTP"] },
    { ...dasar, id: 2, status: "Booking", jaminan_sewa: ["E-KTP", "SIM"] },
    { ...dasar, id: 3, status: "Selesai", jaminan_sewa: ["E-KTP", "SIM"] },
  ];
  const q = {
    gabungStatus: "booking",
    penyewa: "A",
    hp: "081",
    alamat: "-",
    jaminan: ["E-KTP", "SIM"],
    ambilISO: "T1",
    kembaliISO: "T2",
  };
  assert.equal(cariBookingSama(daftar, q).id, 2);
  assert.equal(cariBookingSama(daftar, { ...q, gabungStatus: "off" }), null);
  assert.equal(cariBookingSama(daftar, { ...q, kembaliISO: "T9" }), null);
  assert.equal(
    cariBookingSama([{ ...daftar[1], status: "Disewa" }], {
      ...q,
      gabungStatus: "booking_disewa",
    }).id,
    2,
  );
});

test("susunTransaksiBooking: field inti, diskon, dan DP", () => {
  const trx = susunTransaksiBooking({
    id: 1,
    noInvoice: "INV-1",
    penyewa: "A",
    hp: "081",
    alamat: "-",
    jaminan: ["E-KTP"],
    ambilISO: "T1",
    kembaliISO: "T2",
    durasiTeks: "1 hari",
    cart: [{ idBarang: 7, ref: { nama: "Tripod", jenis: "satuan" }, qty: 1, subtotal: 100000 }],
    diskon: {
      biayaAkhir: 90000,
      diskonMember: 10000,
      diskonPromo: 0,
      diskonCustom: 0,
      totalDiskon: 10000,
      persenEfektif: 10,
      sumberDiskon: "member",
    },
    memberDipilih: { sumber: "member", id: 9, nama: "Budi" },
    promoDipilih: null,
    dp: 50000,
    dpMetode: "Tunai",
    namaPelayan: "Rizki",
    printilan: { mode: "dicentang", daftar: [], terpilih: [], custom: "" },
    biayaAsli: 100000,
  });
  assert.equal(trx.status, "Booking");
  assert.equal(trx.biaya, 90000);
  assert.equal(trx.diskon.memberId, 9);
  assert.equal(trx.diskon.biayaAsli, 100000);
  assert.equal(trx.pembayaran.dp, 50000);
  assert.equal(trx.pembayaran.riwayatBayar[0].catatan, "DP Booking");
  assert.equal(trx.riwayatDilayani[0].aksi, "booking");
});

test("susunTransaksiBooking: tanpa diskon & tanpa DP", () => {
  const trx = susunTransaksiBooking({
    id: 2,
    noInvoice: "INV-2",
    penyewa: "A",
    hp: "081",
    alamat: "-",
    jaminan: [],
    ambilISO: "T1",
    kembaliISO: "T2",
    durasiTeks: "1 jam",
    cart: [],
    diskon: {
      biayaAkhir: 50000,
      diskonMember: 0,
      diskonPromo: 0,
      diskonCustom: 0,
      totalDiskon: 0,
    },
    memberDipilih: null,
    promoDipilih: null,
    dp: 0,
    namaPelayan: "Rizki",
    printilan: {},
    biayaAsli: 50000,
  });
  assert.equal(trx.diskon, undefined);
  assert.equal(trx.pembayaran, undefined);
});

test("susunMergeTarget: tambah item/biaya/diskon/DP tanpa mutasi asal", () => {
  const target = {
    id: 5,
    items: [{ idBarang: 1 }],
    biaya: 100000,
    denda: 0,
    total_akhir: 100000,
    pembayaran: { dp: 0, riwayatBayar: [] },
  };
  const hasil = susunMergeTarget(target, {
    cart: [{ idBarang: 2 }],
    diskon: { biayaAkhir: 50000, diskonMember: 0, diskonPromo: 0, totalDiskon: 5000 },
    dp: 20000,
    dpMetode: "Tunai",
    memberDipilih: null,
    promoDipilih: { kode: "X" },
    biayaAsli: 50000,
  });
  assert.equal(hasil.items.length, 2);
  assert.equal(hasil.biaya, 150000);
  assert.equal(hasil.total_akhir, 150000);
  assert.equal(hasil.diskon.totalDiskon, 5000);
  assert.equal(hasil.diskon.kodePromo, "X");
  assert.equal(hasil.pembayaran.dp, 20000);
  assert.equal(hasil.pembayaran.riwayatBayar.at(-1).catatan, "DP Item Tambahan");
  assert.equal(target.items.length, 1);
  assert.equal(target.biaya, 100000);
});
