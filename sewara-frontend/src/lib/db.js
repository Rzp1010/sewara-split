/**
 * Data layer frontend Sewara — sisa domain yang belum dipisah.
 *
 * Sudah dipindah: settings → `@/lib/settings`, transaksi/bukti bayar/chat →
 * `@/features/transactions/api`, stok → `@/features/inventory/lib/stok`,
 * aturan DP → `@/features/transactions/lib/dp`, promo kedaluwarsa →
 * `@/features/booking/lib/kadaluarsa`. Jangan tambah fungsi baru di sini;
 * taruh di modul domainnya.
 *
 * Semua data lewat backend API (`@/lib/api-client`); tidak ada Supabase.
 */

import { api, apiRequest, API_BASE, apiFetch } from '@/lib/api-client';
import { samaOrangnya } from '@/lib/utils';
import { kirimEventData, laporError } from '@/lib/data-events';
import { getTransactionsLaporan } from '@/features/transactions/api';

// ============================================================================
// INVENTORY
// ============================================================================

export async function getInventory() {
  const { inventory } = await api.inventory.getAll();
  return inventory || [];
}

export async function getInventoryByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const { inventory } = await api.inventory.getAllByIds(ids);
  return inventory || [];
}

export async function getInventoryRingkas() {
  const { inventory } = await api.inventory.getRingkas();
  return inventory || [];
}

export async function updateInventory(rows) {
  if (!rows || rows.length === 0) return true;
  try {
    for (const row of rows) {
      const { id, ...data } = row;
      if (id !== undefined && id !== null) {
        await api.inventory.update(id, data);
      } else {
        await api.inventory.create(data);
      }
    }
  } catch (e) {
    console.error('updateInventory error:', e.message);
    laporError(`Gagal memperbarui inventaris: ${e.message}`);
    return false;
  }
  kirimEventData();
  return true;
}

export async function hapusInventory(ids) {
  if (!ids || ids.length === 0) return { ok: true, error: null };
  try {
    await api.inventory.bulkDelete(ids);
  } catch (e) {
    console.error('hapusInventory error:', e.message);
    laporError(`Gagal menghapus inventaris: ${e.message}`);
    return { ok: false, code: e.code || 'DELETE_FAILED', error: e.message };
  }
  kirimEventData();
  return { ok: true, error: null };
}

// ============================================================================
// HEADER INVOICE — upload/hapus gambar header (multipart, ganti tulisan INVOICE)
// ============================================================================

const TIPE_HEADER = ['image/png', 'image/jpeg', 'image/webp'];
const MAKS_HEADER = 5_000_000;

/** Upload gambar header invoice. -> { ok, path } | { ok:false, error } */
export async function uploadInvoiceHeader(file) {
  if (!file) return { ok: false, error: 'Pilih gambar dulu.' };
  if (!TIPE_HEADER.includes(file.type))
    return { ok: false, error: 'Format harus PNG, JPG, atau WebP.' };
  if (file.size > MAKS_HEADER)
    return { ok: false, error: 'Ukuran gambar maksimal 5MB.' };

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 90_000);
  try {
    let berkas = file;
    if (file.size > 1_500_000 && typeof window !== 'undefined') {
      try {
        const imageCompression = (await import('browser-image-compression')).default;
        berkas = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true, fileType: file.type });
      } catch {
        berkas = file; // kompresi gagal -> pakai file asli
      }
    }
    const fd = new FormData();
    fd.append('file', berkas);
    const data = await api.invoice.headerUpload(fd);
    const path = data?.path;
    if (!path) throw new Error('Upload gagal: path tidak diterima.');
    return { ok: true, path };
  } catch (e) {
    console.error('uploadInvoiceHeader error:', e.name === 'AbortError' ? 'upload timeout 90s' : e.message);
    return { ok: false, error: e.name === 'AbortError' ? 'Upload timeout (>90 detik).' : (e.message || 'Upload gagal.') };
  } finally {
    clearTimeout(timer);
  }
}

/** Hapus gambar header invoice. -> { ok } (404 dianggap sukses) */
export async function hapusInvoiceHeader(path) {
  if (!path) return { ok: true };
  try {
    await api.invoice.headerDelete(path);
    return { ok: true };
  } catch (e) {
    if (e.status === 404) return { ok: true };
    console.error('hapusInvoiceHeader error:', e.message);
    return { ok: false, error: e.message };
  }
}

// ============================================================================
// MEMBER
// ============================================================================

export async function getMembers() {
  const { members } = await api.members.getAll();
  return members || [];
}

export async function getPelanggan() {
  const data = await apiRequest('/api/pelanggan');
  return data?.pelanggan || [];
}

export async function upsertPelanggan({ nama, hp, email, alamat }) {
  const data = await apiRequest('/api/pelanggan', { method: 'POST', body: JSON.stringify({ nama, hp, email, alamat }) });
  kirimEventData();
  return data?.pelanggan;
}

export async function hapusPelanggan(id) {
  await apiRequest(`/api/pelanggan/${encodeURIComponent(id)}`, { method: 'DELETE' });
  kirimEventData();
}

export async function patchPelanggan(id, patch) {
  const data = await apiRequest(`/api/pelanggan/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  kirimEventData();
  return data?.pelanggan;
}

export async function uploadDokumenPelanggan({ pelangganId, file, label, index }) {
  const form = new FormData();
  form.append('file', file);
  form.append('pelangganId', String(pelangganId));
  form.append('label', label);
  form.append('index', String(index));
  const result = await apiRequest('/api/pelanggan/upload', { method: 'POST', body: form });
  kirimEventData();
  return result;
}

export async function uploadDokumenMember({ memberId, file, label, index }) {
  const form = new FormData();
  form.append('file', file);
  form.append('memberId', String(memberId));
  form.append('label', label);
  form.append('index', String(index));
  const response = await apiFetch('/api/member/upload', { method: 'POST', body: form });
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || 'Gagal mengunggah dokumen.');
  kirimEventData();
  return result;
}

export function urlDokumenMember(path) {
  return `${API_BASE}/api/member/photo?key=${encodeURIComponent(path)}`;
}

export function urlDokumenPelanggan(path) {
  return `${API_BASE}/api/pelanggan/photo?key=${encodeURIComponent(path)}`;
}

export async function simpanMember(member) {
  try {
    const body = { ...member };
    delete body.user_id;
    delete body.tipeNama;
    delete body.diskon_persen;
    const id = body.id;
    delete body.id;

    const hasil = id
      ? await api.members.update(id, body)
      : await api.members.create(body);
    kirimEventData();
    return { ok: true, data: hasil.member };
  } catch (e) {
    console.error('simpanMember error:', e.message);
    return { ok: false, error: e.message };
  }
}

export async function hapusMember(id) {
  try {
    await api.members.delete(id);
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error('hapusMember error:', e.message);
    return { ok: false, error: e.message };
  }
}

export async function getMemberTemplates() {
  const { memberTypes } = await api.memberTypes.getAll();
  return memberTypes || [];
}

export async function simpanMemberTemplate(tpl) {
  try {
    const row = { ...tpl };
    const id = row.id;
    delete row.id;
    delete row.user_id;

    const hasil = id
      ? await apiRequest(`/api/member-types/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(row),
        })
      : await api.memberTypes.create(row);
    kirimEventData();
    return { ok: true, data: hasil.memberType };
  } catch (e) {
    console.error('simpanMemberTemplate error:', e.message);
    return { ok: false, error: e.message };
  }
}

export async function hapusMemberTemplate(id) {
  try {
    await api.memberTypes.delete(id);
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error('hapusMemberTemplate error:', e.message);
    return { ok: false, error: e.message };
  }
}

// ============================================================================
// BLACKLIST PENYEWA
// ============================================================================

export async function getBlacklist() {
  try {
    const data = await api.blacklist.getAll();
    const list = Array.isArray(data) ? data : data?.blacklist;
    return Array.isArray(list) ? list : [];
  } catch (e) {
    console.error('getBlacklist error:', e.message);
    return null;
  }
}

export async function tambahBlacklist(entry) {
  try {
    const hasil = await api.blacklist.create(entry);
    kirimEventData();
    return { ok: true, data: hasil?.entry || hasil };
  } catch (e) {
    console.error('tambahBlacklist error:', e.message);
    return { ok: false, error: e.message, code: e.code };
  }
}

export async function ubahBlacklist(id, entry) {
  try {
    const hasil = await api.blacklist.update(id, entry);
    kirimEventData();
    return { ok: true, data: hasil?.entry || hasil };
  } catch (e) {
    console.error('ubahBlacklist error:', e.message);
    return { ok: false, error: e.message, code: e.code };
  }
}

export async function hapusBlacklist(id) {
  try {
    await api.blacklist.remove(id);
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error('hapusBlacklist error:', e.message);
    return { ok: false, error: e.message, code: e.code };
  }
}

export async function cekBlacklist(nama, hp) {
  try {
    return await api.blacklist.check(nama, hp);
  } catch (e) {
    console.error('cekBlacklist error:', e.message);
    return { hit: false };
  }
}

/** Upload satu foto jaminan ke entri blacklist yang SUDAH ada. -> {ok} */
export async function uploadBlacklistFoto(entryId, file, label) {
  try {
    const fd = new FormData();
    fd.append('entryId', String(entryId));
    fd.append('file', file);
    if (label) fd.append('label', label);
    await api.blacklist.upload(fd);
    return { ok: true };
  } catch (e) {
    console.error('uploadBlacklistFoto error:', e.message);
    return { ok: false, error: e.message };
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

// ============================================================================
// PROMO
// ============================================================================

 /** Backend sudah menandai yang kedaluwarsa saat GET; ini tinggal diteruskan. */
export async function tandaiPromoKadaluarsa(promos) {
  return promos || [];
}

export async function getPromoCodes() {
  const { promos } = await api.promo.getAll();
  return promos || [];
}

export async function validasiPromo(id) {
  const hasil = await api.promo.validate(id);
  if (!hasil.valid) return { ok: false, error: hasil.error, data: hasil.promo };
  return { ok: true, data: hasil.promo };
}

export async function simpanPromo(promo) {
  try {
    const row = { ...promo };
    const id = row.id;
    delete row.id;
    delete row.user_id;

    const hasil = id
      ? await api.promo.update(id, row)
      : await api.promo.create(row);
    kirimEventData();
    return { ok: true, data: hasil.promo };
  } catch (e) {
    console.error('simpanPromo error:', e.message);
    return { ok: false, error: e.message };
  }
}

export async function hapusPromo(id) {
  try {
    await api.promo.delete(id);
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error('hapusPromo error:', e.message);
    return { ok: false, error: e.message };
  }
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

// ============================================================================
// LOG AKTIVITAS
// ============================================================================

export async function getLogs(startDate, endDate) {
  const { logs } = await api.logs.getAll({ startDate, endDate });
  return logs || [];
}

export async function getLogsTerbaru(offset, limit = 200) {
  const { logs } = await api.logs.getAll({ offset, limit });
  return logs || [];
}

export async function tambahLogs(rows) {
  if (!rows || rows.length === 0) return true;
  try {
    await api.logs.create(rows);
  } catch (e) {
    console.error('tambahLogs error:', e.message);
    laporError(`Gagal mencatat log: ${e.message}`);
    return false;
  }
  kirimEventData();
  return true;
}

export async function deleteLogs(logIds) {
  if (!logIds || logIds.length === 0) return { ok: true, dihapus: 0, error: null };
  try {
    const { deleted } = await api.logs.delete({ ids: logIds });
    return { ok: true, dihapus: deleted || 0, error: null };
  } catch (e) {
    return { ok: false, dihapus: 0, error: `Gagal menghapus log: ${e.message}` };
  }
}

export async function deleteOldLogs() {
  try {
    const { deleted } = await api.logs.delete({ olderThanDays: 90 });
    return { ok: true, dihapus: deleted || 0, error: null };
  } catch (e) {
    return { ok: false, dihapus: 0, error: `Gagal membersihkan log lama: ${e.message}` };
  }
}

export async function getLoginLogs() {
  try {
    const { logs } = await api.loginLogs.getAll();
    return { ok: true, data: logs || [], error: null };
  } catch (e) {
    console.error('getLoginLogs error:', e.message);
    return { ok: false, data: [], error: e.message };
  }
}

// ============================================================================
// DASHBOARD
// ============================================================================

export async function getRekapStatus(rentang = null) {
  const params = rentang?.mulai && rentang?.akhir
    ? { mulai: rentang.mulai, akhir: rentang.akhir }
    : {};
  const { rekapStatus } = await api.dashboard.getStats(params);
  return rekapStatus;
}

export async function getPembayaranRentang(rentang = null) {
  const params = rentang?.mulai && rentang?.akhir
    ? { mulai: rentang.mulai, akhir: rentang.akhir }
    : {};
  const { pembayaran } = await api.dashboard.getStats(params);
  return pembayaran;
}

export async function getDashboardManajemen() {
  const { manajemen } = await api.dashboard.getManajemen();
  return manajemen;
}

// ============================================================================
// AKUN & ADMIN
// ============================================================================

export async function getNamaInvoice() {
  try {
    const { user } = await api.auth.me();
    return (
      user?.nama_invoice ||
      user?.nama_lengkap ||
      user?.username ||
      user?.email ||
      null
    );
  } catch (e) {
    console.error('getNamaInvoice error:', e.message);
    return null;
  }
}

/** Profil lengkap user (bentuk lama dipakai halaman sdm/manajemen). */
export async function getRole(email) {
  if (!email) return null;
  try {
    const { profile } = await api.profiles.getByEmail(email);
    if (!profile) return null;
    return {
      role: profile.role,
      isActive: profile.is_active,
      nama: profile.nama_lengkap,
      ownerId: profile.owner_id,
      username: profile.username,
      namaInvoice: profile.nama_invoice,
      status: profile.status,
      subscribedUntil: profile.subscribed_until,
    };
  } catch (e) {
    console.error('getRole error:', e.message);
    return null;
  }
}

export async function listStaff() {
  try {
    const { users } = await api.admin.listUsers();
    const staff = (users || []).filter(
      (u) => u.role === 'cs' || u.role === 'gudang',
    );
    return { ok: true, data: staff, error: null };
  } catch (e) {
    console.error('listStaff error:', e.message);
    return { ok: false, data: [], error: 'Gagal memuat daftar staf.' };
  }
}

export async function listOwners() {
  try {
    const { users } = await api.admin.listUsers();
    const owners = (users || []).filter((u) => u.role === 'owner');
    return { ok: true, data: owners, error: null };
  } catch (e) {
    console.error('listOwners error:', e.message);
    return { ok: false, data: [], error: 'Gagal memuat daftar Owner.' };
  }
}

export async function getAdminLogs() {
  try {
    const { logs } = await api.admin.logs();
    return { ok: true, data: logs || [], error: null };
  } catch (e) {
    return { ok: false, data: [], error: 'Gagal memuat log admin.' };
  }
}

export async function createUser(userData) {
  try {
    await api.admin.createUser(userData);
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function deleteUser(email) {
  try {
    await api.admin.deleteUser(email);
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function updateUser(updates) {
  const isPasswordUpdate = Boolean(updates.password);
  try {
    await api.admin.patchUser({
      email: updates.email,
      action: isPasswordUpdate ? 'ubah_password' : 'edit_profil',
      ...(isPasswordUpdate ? { new_password: updates.password } : {}),
      ...(!isPasswordUpdate
        ? {
            nama_lengkap: updates.nama_lengkap,
            username: updates.username,
            nama_invoice: updates.nama_invoice,
          }
        : {}),
    });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function unlockUser(email) {
  try {
    await api.admin.patchUser({ email, action: 'unlock_akun' });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function setRole(email, role) {
  try {
    await api.admin.patchUser({ email, action: 'set_role', role });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function _setRoleLegacy(email, role) {
  return setRole(email, role);
}

export async function toggleActive(email) {
  try {
    const { is_active } = await api.admin.patchUser({
      email,
      action: 'toggle_active',
    });
    return { ok: true, is_active, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function setujuiPendaftaran(email, durasi) {
  try {
    await api.admin.patchUser({ email, action: 'setujui_registrasi', durasi });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function tolakPendaftaran(email) {
  try {
    await api.admin.patchUser({ email, action: 'tolak_registrasi' });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function perpanjangLangganan(email, durasi) {
  try {
    await api.admin.patchUser({ email, action: 'perpanjang_langganan', durasi });
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function checkOwnerExists(email) {
  const profil = await getRole(email);
  return profil?.role === 'owner';
}

export async function createOwnerAccount(email, password, nama) {
  return createUser({ email, password, nama_lengkap: nama, role: 'owner' });
}

// ============================================================================
// AUTH & DATA WIPE
// ============================================================================

/** Login lewat backend (lockout ditangani server). */
export async function loginApi(email, password) {
  try {
    await api.auth.login(email, password);
    return { ok: true, error: null };
  } catch (e) {
    return {
      ok: false,
      status: e.status || 0,
      error: e.message,
      retryAfterMs: e.retryAfterMs || 0,
    };
  }
}

export async function registerApi(email, password, nama_lengkap, nama_bisnis) {
  try {
    await api.auth.register(email, password, nama_lengkap, nama_bisnis);
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, status: e.status || 0, error: e.message };
  }
}

/** Kosongkan seluruh data tenant (owner/superadmin). */
export async function hapusSemuaData() {
  try {
    const hasil = await apiRequest('/api/admin/data', { method: 'POST' });
    kirimEventData();
    return hasil.total || null;
  } catch (e) {
    console.error('hapusSemuaData error:', e.message);
    laporError(e.message);
    return null;
  }
}