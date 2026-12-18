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