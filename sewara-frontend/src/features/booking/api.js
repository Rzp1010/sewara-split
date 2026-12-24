/**
 * API domain booking: endpoint yang dipakai alur booking (inventaris by id,
 * cek blacklist, saran pelanggan, validasi/pakai promo).
 *
 * Transaksi (`@/features/transactions/api`) dan inventory/blacklist/promo
 * bersama tetap diimpor dari pemiliknya masing-masing.
 */

import { api } from "@/lib/api-client";
import { kirimEventData } from "@/lib/data-events";
import { samaOrangnya } from "@/lib/penyewa";
import { getMembers } from "@/lib/db";
import { getTransactionsLaporan } from "@/features/transactions/api";

export async function getInventoryByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const { inventory } = await api.inventory.getAllByIds(ids);
  return inventory || [];
}

export async function cekBlacklist(nama, hp) {
  try {
    return await api.blacklist.check(nama, hp);
  } catch (e) {
    console.error('cekBlacklist error:', e.message);
    return { hit: false };
  }
}

/** Error request saran terakhir; getter dipakai halaman pelanggan tanpa mengubah bentuk hasil. */
let pelangganSuggestionsGagal = false;
export function getPelangganSuggestionsGagalTerakhir() {
  return pelangganSuggestionsGagal;
}

/** Saran pelanggan: member + riwayat transaksi. */
export async function getPelangganSuggestions() {
  pelangganSuggestionsGagal = false;
  try {
    const [members, transactions] = await Promise.all([
      getMembers(),
      getTransactionsLaporan().catch((e) => {
        pelangganSuggestionsGagal = true;
        console.error('getPelangganSuggestions transactions error:', e.message);
        return [];
      }),
    ]);

    const memberSuggestions = (members || []).map((m) => ({
      ...m,
      sumber: 'member',
    }));

    const history = [];
    for (const t of transactions || []) {
      const calon = {
        id: `history-${t.id}`,
        nama: String(t.penyewa || '').trim(),
        hp: t.hp_penyewa || '',
        alamat: t.alamat_penyewa || '',
        status: 'history',
        sumber: 'history',
        diskon_persen: 0,
      };
      if (!calon.nama) continue;
      if (memberSuggestions.some((m) => samaOrangnya(calon, m))) continue;

      const ada = history.find((h) => samaOrangnya(calon, h));
      if (ada) {
        // Riwayat sudah paling baru lebih dulu; lengkapi hanya data yang kosong.
        if (!ada.hp && calon.hp) {
          ada.hp = calon.hp;
          if (calon.alamat) ada.alamat = calon.alamat;
        }
        continue;
      }
      history.push(calon);
    }
    return [...history, ...memberSuggestions];
  } catch (e) {
    pelangganSuggestionsGagal = true;
    console.error('getPelangganSuggestions error:', e.message);
    return [];
  }
}

export async function validasiPromo(id) {
  const hasil = await api.promo.validate(id);
  if (!hasil.valid) return { ok: false, error: hasil.error, data: hasil.promo };
  return { ok: true, data: hasil.promo };
}

export async function pakaiPromo(id) {
  try {
    await api.promo.use(id);
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error('pakaiPromo error:', e.message);
    return { ok: false, error: e.message };
  }
}
