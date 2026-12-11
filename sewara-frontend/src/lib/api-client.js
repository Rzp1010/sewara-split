// Dasar alamat API. Dikosongkan dengan sengaja: bundel memakai **origin yang
// sama** (relatif), jadi halaman https memanggil https dan ganti domain/IP tidak
// perlu bangun ulang. Isi NEXT_PUBLIC_API_URL hanya kalau frontend dan API memang
// beda origin (mis. frontend di Cloudflare Pages); di dev lokal pun begitu.
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

/**
 * Fetch helper untuk backend API.
 * @param {string} endpoint - path API (misal: '/api/auth/login')
 * @param {object} options - fetch options (method, body, headers, dll)
 * @returns {Promise<any>} isi response.data
 */
export async function apiRequest(endpoint, options = {}) {
  // FormData: jangan set Content-Type — browser yang pasang boundary multipart.
  const isForm =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include', // kirim cookie sesi ke backend
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });

  const data = await res.json();

  if (!res.ok || !data.ok) {
    const msg =
      (typeof data.error === 'object' ? data.error?.message : data.error) ||
      data.message ||
      'Request failed';
    const error = new Error(msg);
    error.status = res.status;
    error.code = data.error?.code;
    error.retryAfterMs = data.retryAfterMs;
    throw error;
  }

  return data.data;
}

/**
 * Fetch mentah ke API — untuk aliran non-JSON (unduhan/unggah berkas) yang butuh
 * Response utuh. Komponen dan pages wajib lewat sini, bukan memanggil fetch
 * sendiri, supaya API_BASE dan cookie sesi selalu konsisten.
 */
export async function apiFetch(endpoint, options = {}) {
  return fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include',
  });
}

/** Bangun query string, buang nilai kosong. */
function qs(params = {}) {
  const clean = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== '',
  );
  return clean.length ? '?' + new URLSearchParams(clean).toString() : '';
}

/**
 * API client — semua endpoint backend Sewara.
 */
export const api = {
  auth: {
    login: (email, password) =>
      apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
    me: () => apiRequest('/api/auth/me'),
    resendVerification: (email) =>
      apiRequest('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    register: (email, password, namaLengkap, namaBisnis) =>
      apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          nama_lengkap: namaLengkap,
          nama_bisnis: namaBisnis,
        }),
      }),
  },

  inventory: {
    getAll: (params) => apiRequest(`/api/inventory${qs(params)}`),
    getAllByIds: (ids) => apiRequest(`/api/inventory${qs({ ids: ids.join(',') })}`),
    getRingkas: () => apiRequest(`/api/inventory${qs({ ringkas: 1 })}`),
    create: (data) =>
      apiRequest('/api/inventory', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      apiRequest(`/api/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id) => apiRequest(`/api/inventory/${id}`, { method: 'DELETE' }),
    bulkDelete: (ids) =>
      apiRequest('/api/inventory/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  },

  transactions: {
    getAll: (params) => apiRequest(`/api/transactions${qs(params)}`),
    getById: (id) => apiRequest(`/api/transactions/${id}`),
    create: (data) =>
      apiRequest('/api/transactions', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      apiRequest(`/api/transactions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    paksaSelesai: (id, data) =>
      apiRequest(`/api/transactions/${id}/paksa-selesai`, {
        method: 'POST',
        body: JSON.stringify(data || {}),
      }),
    kembali: (id, data) =>
      apiRequest(`/api/transactions/${id}/kembali`, {
        method: 'POST',
        body: JSON.stringify(data || {}),
      }),
    items: {
      get: (transactionId) =>
        apiRequest(`/api/transaction-items${qs({ transaction_id: transactionId })}`),
      getBulk: (transactionIds) =>
        apiRequest(
          `/api/transaction-items${qs({ transaction_ids: transactionIds.join(',') })}`,
        ),
      getAll: () => apiRequest(`/api/transaction-items${qs({ all: 1 })}`),
      save: (transactionId, items) =>
        apiRequest('/api/transaction-items', {
          method: 'POST',
          body: JSON.stringify({ transaction_id: transactionId, items }),
        }),
    },
  },

  invoice: {
    nextNumber: () => apiRequest('/api/invoice-counter', { method: 'POST' }),
    headerGet: () => `${API_BASE}/api/invoice/header`,
    headerUpload: (fd) =>
      apiRequest('/api/invoice/header', { method: 'POST', body: fd }),
    headerDelete: (path) =>
      apiRequest(`/api/invoice/header${qs({ path })}`, { method: 'DELETE' }),
  },

  pembayaran: {
    reminder: (params) => apiRequest(`/api/pembayaran/reminder${qs(params)}`),
    reminderAck: (bulan) =>
      apiRequest('/api/pembayaran/reminder-ack', {
        method: 'POST',
        body: JSON.stringify({ bulan }),
      }),
  },

  members: {
    getAll: () => apiRequest('/api/members'),
    create: (data) =>
      apiRequest('/api/members', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      apiRequest(`/api/members/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id) => apiRequest(`/api/members/${id}`, { method: 'DELETE' }),
  },

  blacklist: {
    getAll: () => apiRequest('/api/blacklist'),
    create: (data) =>
      apiRequest('/api/blacklist', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      apiRequest(`/api/blacklist/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id) => apiRequest(`/api/blacklist/${id}`, { method: 'DELETE' }),
    check: (nama, hp) => apiRequest(`/api/blacklist/check${qs({ nama, hp })}`),
    upload: (fd) => apiRequest('/api/blacklist/upload', { method: 'POST', body: fd }),
    photoUrl: (path) => `${API_BASE}/api/blacklist/header?path=${encodeURIComponent(path)}`,
  },

  memberTypes: {
    getAll: () => apiRequest('/api/member-types'),
    create: (data) =>
      apiRequest('/api/member-types', { method: 'POST', body: JSON.stringify(data) }),
    delete: (id) => apiRequest(`/api/member-types/${id}`, { method: 'DELETE' }),
  },

  profiles: {
    getAll: () => apiRequest('/api/profiles'),
    getByEmail: (email) => apiRequest(`/api/profiles${qs({ email })}`),
  },

  settings: {
    getAll: () => apiRequest('/api/settings'),
    get: (key) => apiRequest(`/api/settings${qs({ key })}`),
    upsert: (data) =>
      apiRequest('/api/settings', { method: 'POST', body: JSON.stringify(data) }),
  },

  promo: {
    getAll: () => apiRequest('/api/promo'),
    create: (data) =>
      apiRequest('/api/promo', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      apiRequest(`/api/promo/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id) => apiRequest(`/api/promo/${id}`, { method: 'DELETE' }),
    validate: (id) =>
      apiRequest('/api/promo/validate', { method: 'POST', body: JSON.stringify({ id }) }),
    use: (id) =>
      apiRequest('/api/promo/use', { method: 'POST', body: JSON.stringify({ id }) }),
  },

  logs: {
    getAll: (params) => apiRequest(`/api/logs${qs(params)}`),
    create: (data) =>
      apiRequest('/api/logs', { method: 'POST', body: JSON.stringify(data) }),
    delete: (payload) =>
      apiRequest('/api/logs', { method: 'DELETE', body: JSON.stringify(payload) }),
  },

  loginLogs: {
    getAll: (params) => apiRequest(`/api/logs/login${qs(params)}`),
  },

  chat: {
    getAll: (params) => apiRequest(`/api/chat${qs(params)}`),
    kirim: (data) =>
      apiRequest('/api/chat', { method: 'POST', body: JSON.stringify(data) }),
    hapus: (id) => apiRequest(`/api/chat/${id}`, { method: 'DELETE' }),
    unread: () => apiRequest('/api/chat/unread'),
    baca: (data) =>
      apiRequest('/api/chat/read', { method: 'POST', body: JSON.stringify(data || {}) }),
  },

  changelog: {
    publik: () => apiRequest('/api/changelog'),
    admin: () => apiRequest('/api/changelog/admin'),
    simpan: (items) =>
      apiRequest('/api/changelog/admin', {
        method: 'PUT',
        body: JSON.stringify({ items }),
      }),
  },

  dashboard: {
    getStats: (params) => apiRequest(`/api/dashboard${qs(params)}`),
    getManajemen: () => apiRequest('/api/dashboard/manajemen'),
  },

  admin: {
    listUsers: () => apiRequest('/api/admin/users'),
    createUser: (data) =>
      apiRequest('/api/admin/users', { method: 'POST', body: JSON.stringify(data) }),
    deleteUser: (email) =>
      apiRequest('/api/admin/users', {
        method: 'DELETE',
        body: JSON.stringify({ email }),
      }),
    patchUser: (data) =>
      apiRequest('/api/admin/users', { method: 'PATCH', body: JSON.stringify(data) }),
    logs: () => apiRequest('/api/admin/logs'),
  },
};