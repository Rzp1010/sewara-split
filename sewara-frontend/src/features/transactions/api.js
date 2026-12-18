/**
 * API domain transaksi: transaksi, item, pembayaran/bukti bayar, chat internal.
 *
 * Satu-satunya tempat panggilan endpoint transaksi. Halaman/komponen impor
 * dari sini, bukan dari `@/lib/api-client` langsung.
 */

import { api, apiFetch, API_BASE } from "@/lib/api-client";
import { kirimEventData, laporError } from "@/lib/data-events";

// ============================================================================
// TRANSAKSI
// ============================================================================

export async function getTransactions() {
  const { transactions } = await api.transactions.getAll();
  return transactions || [];
}

export async function getTransactionsRingkas() {
  const { transactions } = await api.transactions.getAll({ kolom: "ringkas" });
  return transactions || [];
}

export async function getTransactionsAktif() {
  const { transactions } = await api.transactions.getAll({
    kolom: "kartu",
    status: "Booking,Disewa",
  });
  return transactions || [];
}

export async function getTransactionsSelesai(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({
    kolom: "kartu",
    status: "Selesai",
    mulai,
    akhir,
    tanggalKolom: "ambil",
  });
  return transactions || [];
}

export async function getTransactionsBelumSelesai(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({
    kolom: "kartu",
    status: "Belum Selesai",
    mulai,
    akhir,
    tanggalKolom: "ambil",
  });
  return transactions || [];
}

export async function getTransactionsRange(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({ mulai, akhir });
  return transactions || [];
}

export async function getTransactionsRangeRingkas(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({
    kolom: "ringkas",
    mulai,
    akhir,
  });
  return transactions || [];
}

export async function getTransactionsOverlapAktif(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({
    kolom: "kartu",
    status: "Booking,Disewa",
    mulai,
    akhir,
  });
  return transactions || [];
}

export async function getTransactionsLaporan() {
  const { transactions } = await api.transactions.getAll({ kolom: "laporan" });
  return transactions || [];
}

export async function getTransactionsLaporanRange(mulai, akhir) {
  const { transactions } = await api.transactions.getAll({
    kolom: "laporan",
    mulai,
    akhir,
    rentangKolom: "kembali",
  });
  return transactions || [];
}

export async function getTransactionsStatistik() {
  const { transactions } = await api.transactions.getAll({ kolom: "statistik" });
  return transactions || [];
}

export async function getTransactionsCari(q, hideRiwayat) {
  if (!q) return [];
  const { transactions } = await api.transactions.getAll({
    cari: q,
    hideRiwayat: hideRiwayat ? 1 : undefined,
  });
  return transactions || [];
}

export async function getTransactionById(id) {
  const { transaction } = await api.transactions.getById(id);
  return transaction;
}

// Pesan error server terakhir (mis. tolak SN maintenance), dibaca caller via
// getLastDbError() supaya bisa tampil persis, bukan digantikan pesan generik.
let _dbError = null;
export function getLastDbError() {
  const m = _dbError;
  _dbError = null;
  return m;
}

export async function tambahTransactions(rows) {
  if (!rows || rows.length === 0) return true;
  _dbError = null;
  try {
    for (const tx of rows) {
      const res = await api.transactions.create(tx);
      // RPC pakai IDENTITY — id klien (Date.now()) dibuang DB.
      // Backfill id asli supaya caller (mis. upload bukti bayar) bisa lanjut update.
      if (res?.transaction?.id != null) tx.id = res.transaction.id;
    }
  } catch (e) {
    console.error("tambahTransactions error:", e.message);
    _dbError = e.message;
    laporError(`Gagal menyimpan transaksi: ${e.message}`);
    return false;
  }
  kirimEventData();
  return true;
}

export async function updateTransactions(rows) {
  if (!rows || rows.length === 0) return true;
  _dbError = null;
  try {
    for (const tx of rows) await api.transactions.update(tx.id, tx);
  } catch (e) {
    console.error("updateTransactions error:", e.message);
    _dbError = e.message;
    laporError(`Gagal memperbarui transaksi: ${e.message}`);
    return false;
  }
  kirimEventData();
  return true;
}

/**
 * Paksa selesai transaksi macet di board "Belum Selesai" (owner saja).
 * Non-destruktif: hanya status jadi "Selesai"; data tetap utuh.
 * Return transaksi hasil, atau null saat gagal.
 */
export async function paksaSelesaiTransaksi(id, catatan = "") {
  _dbError = null;
  try {
    const { transaction } = await api.transactions.paksaSelesai(id, { catatan });
    kirimEventData();
    return transaction;
  } catch (e) {
    _dbError = e.message;
    laporError(`Gagal memaksa selesai transaksi: ${e.message}`);
    return null;
  }
}

/**
 * Proses serah-terima kembali (terima / lengkapi) di server: status, riwayat,
 * dan mutasi stok inventory.sns/kondisi_sn ditulis atomik dalam satu transaksi.
 * Payload: { denda, waktu_kembali_aktual?, status, entries:[...] }.
 * Return transaksi hasil, atau null saat gagal.
 */
export async function kembalikanTransaksi(id, payload) {
  _dbError = null;
  try {
    const { transaction } = await api.transactions.kembali(id, payload);
    kirimEventData();
    return transaction;
  } catch (e) {
    _dbError = e.message;
    laporError(`Gagal memproses pengembalian: ${e.message}`);
    return null;
  }
}

/** Simpan satu transaksi atomic (backend pakai RPC). */
export async function saveTransactionAtomic(transactionData, items = [], payments = []) {
  const { transaction } = await api.transactions.create({
    transaction: transactionData,
    items,
    payments,
  });
  kirimEventData();
  return transaction;
}

// ============================================================================
// ITEM TRANSAKSI
// ============================================================================

export async function getTransactionItems(transactionId) {
  const { items } = await api.transactions.items.get(transactionId);
  return items || [];
}

export async function getTransactionItemsBulk(transactionIds) {
  if (!transactionIds || transactionIds.length === 0) return {};
  const { itemsByTransaction } = await api.transactions.items.getBulk(transactionIds);
  return itemsByTransaction || {};
}

export async function getTransactionItemsSemua() {
  const { items } = await api.transactions.items.getAll();
  return items || [];
}

export async function saveTransactionItems(transactionId, items) {
  if (!items || items.length === 0) return;
  await api.transactions.items.save(transactionId, items);
}

// ============================================================================
// BUKTI BAYAR — upload/foto/ekspor (multipart + blob, bukan JSON)
// ============================================================================

/** Upload file bukti. -> path string | null */
export async function uploadBuktiBayar(file, transaksiId) {
  if (!file) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 90_000);
  try {
    let berkas = file;
    if (file.size > 1_500_000 && typeof window !== "undefined") {
      try {
        const imageCompression = (await import("browser-image-compression")).default;
        berkas = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true, fileType: file.type });
      } catch {
        berkas = file; // kompresi gagal -> pakai file asli
      }
    }
    const fd = new FormData();
    fd.append("file", berkas);
    fd.append("transaksiId", String(transaksiId));
    const res = await apiFetch("/api/pembayaran/upload", {
      method: "POST",
      body: fd,
      signal: ctl.signal,
    });
    const data = await res.json();
    if (!res.ok || !data.ok)
      throw new Error(data.error?.message || data.message || "Upload gagal");
    // Server membungkus hasil: {ok:true,data:{path}}.
    return data.data?.path || null;
  } catch (e) {
    console.error("uploadBuktiBayar error:", e.name === "AbortError" ? "upload timeout 90s" : e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** URL proxy bukti bayar (stream via backend, auth cookie). */
export function urlBuktiBayar(path) {
  return path ? `${API_BASE}/api/pembayaran/photo?path=${encodeURIComponent(path)}` : null;
}

/** Ekspor bukti bulan YYYY-MM. -> { ok, message } ; trigger download saat ok. */
export async function eksporBuktiBayar(bulan) {
  try {
    const res = await apiFetch(
      `/api/pembayaran/export?bulan=${encodeURIComponent(bulan)}`,
    );
    const ctype = res.headers.get("content-type") || "";
    if (!res.ok || ctype.includes("application/json")) {
      let msg = "Gagal mengekspor bukti bayar.";
      try {
        const data = await res.json();
        msg = data.error?.message || data.message || msg;
      } catch {
        /* biarkan pesan default */
      }
      return { ok: false, message: msg };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bukti-bayar-${bulan}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch (e) {
    console.error("eksporBuktiBayar error:", e.message);
    return { ok: false, message: e.message };
  }
}

/** Nomor invoice berikutnya. */
export async function buatIDUnik() {
  const { no_invoice } = await api.invoice.nextNumber();
  return no_invoice;
}

// ============================================================================
// CHAT INTERNAL
// ============================================================================

export async function getChatMessages({ trxId, limit } = {}) {
  const { messages } = await api.chat.getAll({ trxId, limit });
  return messages || [];
}

// trxId = id transaksi (angka); dikirim sebagai string agar cocok kontrak API.
export async function kirimChat({ trxId, pesan }) {
  const { message } = await api.chat.kirim({
    trxId: trxId ? String(trxId) : null,
    pesan,
  });
  kirimEventData();
  return message;
}

export async function hapusChat(id) {
  await api.chat.hapus(id);
  kirimEventData();
  return true;
}

// Fail-soft: badge saja, jangan sampai halaman gagal render kalau chat belum
// tersedia di backend (mis. produksi Next sebelum cutover).
export async function getChatUnread() {
  try {
    const data = await api.chat.unread();
    return { room: 0, perTrx: {}, total: 0, ...(data || {}) };
  } catch (e) {
    return { room: 0, perTrx: {}, total: 0, error: e.message };
  }
}

export async function tandaiChatDibaca({ trxId } = {}) {
  try {
    await api.chat.baca(trxId ? { trxId: String(trxId) } : {});
    return true;
  } catch {
    return false;
  }
}