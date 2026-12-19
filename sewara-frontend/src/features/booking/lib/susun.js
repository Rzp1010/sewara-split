// Penyusun payload booking — murni, tanpa state/React/API.
import { parseJaminan } from "./jaminan.js";

// Booking aktif penyewa+periode sama persis, untuk opsi "gabungkan".
export function cariBookingSama(
  daftar,
  { gabungStatus, penyewa, hp, alamat, jaminan, ambilISO, kembaliISO },
) {
  if (gabungStatus !== "booking" && gabungStatus !== "booking_disewa") return null;
  return (
    (daftar || [])
      .filter((t) => {
        const aktif =
          gabungStatus === "booking_disewa"
            ? t.status === "Booking" || t.status === "Disewa"
            : t.status === "Booking";
        if (!aktif) return false;
        if (t.penyewa !== penyewa) return false;
        if ((t.hp_penyewa || "") !== hp) return false;
        if ((t.alamat_penyewa || "") !== alamat) return false;
        if ((t.jaminan_sewa || "") !== jaminan) {
          const a = parseJaminan(t.jaminan_sewa).slice().sort().join("|");
          const b = parseJaminan(jaminan).slice().sort().join("|");
          if (a !== b) return false;
        }
        if ((t.waktu_ambil_rencana || "") !== ambilISO) return false;
        if ((t.waktu_kembali_rencana || "") !== kembaliISO) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id)[0] || null
  );
}

// Item keranjang -> payload transaksi; item custom dinormalkan.
export function susunItems(cart) {
  return JSON.parse(
    JSON.stringify(
      cart.map((item) =>
        item.custom
          ? {
              ...item,
              idBarang: null,
              inventory_id: null,
              nama: item.ref.nama,
              harga: item.hargaSatuan,
              jenis: "custom",
              tarif: null,
              qty: 1,
              subtotal: item.hargaSatuan,
              ref: { nama: item.ref.nama, jenis: "custom" },
            }
          : item,
      ),
    ),
  );
}

// Payload transaksi booking baru (no_invoice diambil caller karena async).
export function susunTransaksiBooking({
  id,
  noInvoice,
  penyewa,
  hp,
  alamat,
  jaminan,
  ambilISO,
  kembaliISO,
  durasiTeks,
  cart,
  diskon: d,
  memberDipilih,
  promoDipilih,
  dp,
  dpMetode,
  namaPelayan,
  printilan,
  biayaAsli,
}) {
  const sekarang = new Date().toISOString();
  const memberAktif = memberDipilih?.sumber === "member";
  return {
    id,
    no_invoice: noInvoice,
    penyewa,
    hp_penyewa: hp,
    alamat_penyewa: alamat,
    jaminan_sewa: jaminan,
    waktu_ambil_rencana: ambilISO,
    waktu_kembali_rencana: kembaliISO,
    durasi_teks: durasiTeks,
    items: susunItems(cart),
    biaya: d.biayaAkhir,
    denda: 0,
    total_akhir: d.biayaAkhir,
    diskon:
      d.totalDiskon > 0
        ? {
            memberId: memberAktif ? memberDipilih.id : null,
            memberNama: memberAktif ? memberDipilih.nama : null,
            diskonMember: d.diskonMember,
            memberPersen: d.persenEfektif,
            memberSumber: d.sumberDiskon,
            kodePromo: promoDipilih?.kode || null,
            diskonPromo: d.diskonPromo,
            totalDiskon: d.totalDiskon,
            biayaAsli,
          }
        : undefined,
    status: "Booking",
    riwayatDilayani: [{ aksi: "booking", nama: namaPelayan, tgl: sekarang }],
    dilayani_oleh: namaPelayan,
    pembayaran:
      dp > 0
        ? {
            dp,
            metodeDp: dpMetode,
            tglDp: sekarang,
            riwayatBayar: [
              {
                id: crypto.randomUUID(),
                jumlah: dp,
                metode: dpMetode,
                tgl: sekarang,
                catatan: "DP Booking",
              },
            ],
          }
        : undefined,
    printilan,
  };
}

// Tambahkan item + DP ke booking yang sudah ada (hasil salinan, bukan mutasi).
export function susunMergeTarget(
  target,
  { cart, diskon: d, dp, dpMetode, memberDipilih, promoDipilih, biayaAsli },
) {
  const t = { ...target };
  t.items = [...(t.items || []), ...JSON.parse(JSON.stringify(cart))];
  t.biaya = (t.biaya || 0) + d.biayaAkhir;
  t.total_akhir = (t.biaya || 0) + (t.denda || 0);
  if (d.totalDiskon > 0) {
    const dl = t.diskon || {
      memberId: null,
      memberNama: null,
      diskonMember: 0,
      kodePromo: null,
      diskonPromo: 0,
      totalDiskon: 0,
      biayaAsli: 0,
    };
    t.diskon = {
      memberId:
        memberDipilih?.sumber === "member" ? memberDipilih.id : dl.memberId || null,
      memberNama:
        memberDipilih?.sumber === "member"
          ? memberDipilih.nama
          : dl.memberNama || null,
      diskonMember: dl.diskonMember + d.diskonMember,
      kodePromo: promoDipilih?.kode ?? dl.kodePromo,
      diskonPromo: dl.diskonPromo + d.diskonPromo,
      totalDiskon: dl.totalDiskon + d.totalDiskon,
      biayaAsli: dl.biayaAsli + biayaAsli,
    };
  }
  if (dp > 0) {
    const sekarang = new Date().toISOString();
    t.pembayaran = {
      dp: (t.pembayaran?.dp || 0) + dp,
      metodeDp: t.pembayaran?.metodeDp || dpMetode,
      tglDp: t.pembayaran?.tglDp || sekarang,
      riwayatBayar: [
        ...(t.pembayaran?.riwayatBayar || []),
        {
          id: crypto.randomUUID(),
          jumlah: dp,
          metode: dpMetode,
          tgl: sekarang,
          catatan: "DP Item Tambahan",
        },
      ],
    };
  }
  return t;
}