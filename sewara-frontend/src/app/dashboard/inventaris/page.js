"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useDebounce } from "use-debounce";
import { getInventory, updateInventory, hapusInventory } from "@/lib/db";
import { getTransactionsAktif } from "@/features/transactions/api";
import { getStok } from "@/features/inventory/lib/stok";
import Image from "next/image";
import { createPortal } from "react-dom";

import { formatRupiah } from "@/lib/format";
import { unduhCSV } from "@/lib/csv";
import { kondisiUnit, catatanUnit, opsiKondisi } from "@/features/transactions/lib/kondisi";
import { api } from "@/lib/api-client";
import { useNotify } from "@/components/NotificationProvider";
import SearchableSelect from "@/components/SearchableSelect";
import LoadingOverlay from "@/components/LoadingOverlay";
import ErrorMuat from "@/components/ErrorMuat";

// Inisial avatar dari S/N: potongan paling kiri (max 4 char), fallback karakter pertama.
function inisialSN(sn) {
  const s = String(sn || "");
  return (s.split("-")[0] || s).slice(0, 4) || "?";
}

// Hitung jumlah kondisi live dari daftar draft.
function ringkasKondisi(list) {
  const r = { baik: 0, bermasalah: 0, maintenance: 0 };
  for (const d of list) {
    const k = d?.kondisi || "baik";
    if (r[k] !== undefined) r[k]++;
    else r.baik++;
  }
  return r;
}

// Emoji per value; label teks tetap dari opsiKondisi().
const labelKondisi = (o) => o.label;

export default function InventarisPage() {
  const { notify, confirm: konfirm } = useNotify();
  const [inv, setInv] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [namaTerbuka, setNamaTerbuka] = useState(false);
  const namaInputRef = useRef(null);
  const [tagTerbuka, setTagTerbuka] = useState(false);
  const tagInputRef = useRef(null);
  const tempKomponenRef = useRef([]);
  const [refresh, setRefresh] = useState(0);
  const [dupModal, setDupModal] = useState(null);
  const [snDelModal, setSnDelModal] = useState(null);
  const [kondisiModal, setKondisiModal] = useState(null);
  const [userRole, setUserRole] = useState("");
  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState({
    nama: "",
    tipeSewa: "fleksibel",
    h6: 0,
    h12: 0,
    h24: 0,
    denda: 0,
    snBaru: "",
  });
  const [showTambah, setShowTambah] = useState(false);
  const [editKomponen, setEditKomponen] = useState([]);
  const [editKompPilih, setEditKompPilih] = useState("");
  const [editKompQty, setEditKompQty] = useState(1);
  const [kompPilihCreate, setKompPilihCreate] = useState("");
  const [tabTambah, setTabTambah] = useState("manual");
  const [showExport, setShowExport] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [trxAktif, setTrxAktif] = useState([]);
  const [tampilkanKosong, setTampilkanKosong] = useState(false);
  const [kataKunci, setKataKunci] = useState("");
  const [kataKunciDebounce] = useDebounce(kataKunci, 200);

  async function muat() {
    setLoading(true);
    setGagal(false);
    try {
      const [invData, trxAktifData] = await Promise.all([
        getInventory(),
        getTransactionsAktif(),
      ]);
      setInv(invData);
      setTrxAktif(trxAktifData || []);
      setRefresh((r) => r + 1);
    } catch {
      setGagal(true);
    } finally {
      setLoading(false);
    }
  }

  // S/N yang sedang dipegang transaksi aktif (Booking/Disewa) per id barang.
  // inventory.sns = rak; booking memindahkan S/N keluar rak, kembali mendorong masuk lagi.
  // Disimpan sebagai himpunan S/N supaya satu unit yang dirujuk dua transaksi
  // tidak dihitung dua kali.
  const heldMap = useMemo(() => {
    const map = new Map();
    const tambah = (idBarang, sns) => {
      const kunci = String(idBarang);
      const set = map.get(kunci) || new Set();
      sns.forEach((s) => set.add(String(s).trim()));
      map.set(kunci, set);
    };
    trxAktif.forEach((t) => {
      (t.items || []).forEach((i) => {
        if (!i.idBarang) return;
        if (i.assignedSNs?.length) {
          i.assignedSNs.forEach((a) => {
            if (a.idKomp == null) return;
            tambah(a.idKomp, a.sns || []);
          });
        } else if (i.sn) {
          tambah(
            i.idBarang,
            String(i.sn)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          );
        }
      });
    });
    return map;
  }, [trxAktif]);

  // Semua S/N milik tenant: rak + yang sedang dipegang transaksi aktif.
  const semuaSNSet = (inv) => {
    const set = new Set(
      inv
        .filter((i) => i.jenis === "satuan")
        .flatMap((i) => i.sns || []),
    );
    heldMap.forEach((sns) =>
      sns.forEach((s) => {
        if (s) set.add(s);
      }),
    );
    return set;
  };

  // Total kepemilikan = rak + yang dipegang transaksi aktif (unit distinct).
  const totalDimiliki = (item, inv) => {
    if (item.jenis === "satuan") {
      const set = new Set((item.sns || []).map((s) => String(s).trim()));
      (heldMap.get(String(item.id)) || new Set()).forEach((s) => set.add(s));
      return set.size;
    }
    if (!item.komponen || item.komponen.length === 0) return 0;
    return Math.min(
      ...item.komponen.map((k) => {
        const dbItem = inv.find((x) => String(x.id) === String(k.idBarang));
        const set = new Set((dbItem?.sns || []).map((s) => String(s).trim()));
        (heldMap.get(String(k.idBarang)) || new Set()).forEach((s) => set.add(s));
        return Math.floor(set.size / k.qty);
      }),
    );
  };

  useEffect(() => {
    let aktif = true;
    (async () => {
      setLoading(true);
      setGagal(false);
      try {
        const [invData, trxAktifData] = await Promise.all([
          getInventory(),
          getTransactionsAktif(),
        ]);
        if (!aktif) return;
        setInv(invData);
        setTrxAktif(trxAktifData || []);
      } catch {
        if (aktif) setGagal(true);
      } finally {
        if (aktif) setLoading(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, [refresh]);

  useEffect(() => {
    const handler = () => setRefresh((r) => r + 1);
    window.addEventListener("dataChanged", handler);
    return () => window.removeEventListener("dataChanged", handler);
  }, []);

  useEffect(() => {
    let aktif = true;
    (async () => {
      let role = "";
      try {
        const me = await api.auth.me();
        role = me?.user?.role || "";
      } catch {}
      if (aktif) setUserRole(role);
    })();
    return () => {
      aktif = false;
    };
  }, []);

  function bukaKondisi(item) {
    setKondisiModal({
      id: item.id,
      nama: item.nama,
      sns: [...(item.sns || [])],
      // draft: { [sn]: { kondisi, catatan } } — prefill dari map tersimpan
      draft: Object.fromEntries(
        (item.sns || []).map((s) => [
          s,
          {
            kondisi: kondisiUnit(item, s),
            catatan: catatanUnit(item, s) || "",
          },
        ]),
      ),
    });
  }

  async function simpanKondisi() {
    const inv = await getInventory();
    const item = inv.find((i) => i.id === kondisiModal.id);
    if (!item) return;
    const map = { ...(item.kondisi_sn || {}) };
    for (const s of kondisiModal.sns) {
      const d = kondisiModal.draft[s];
      if (!d || d.kondisi === "baik") {
        delete map[s]; // SN baik = bersih dari map
        continue;
      }
      if (d.kondisi === "bermasalah" && !String(d.catatan || "").trim())
        return notify(`Catatan wajib untuk S/N ${s} yang bermasalah!`, "error");
      map[s] = { kondisi: d.kondisi, catatan: d.catatan?.trim() || null };
    }
    item.kondisi_sn = map;
    if (!(await updateInventory([item])))
      return notify("Gagal menyimpan kondisi. Silakan coba lagi.", "error");
    setKondisiModal(null);
    muat();
    notify("Kondisi unit disimpan!");
  }

  function toggleJenis(e) {
    const v = e.target.value;
    const satuan = document.getElementById("area_satuan");
    const bundling = document.getElementById("area_bundling");
    if (satuan) satuan.style.display = v === "satuan" ? "" : "none";
    if (bundling) bundling.style.display = v === "bundling" ? "" : "none";
  }

  function toggleTipeSewa(e) {
    const tipe = e.target.value;
    const h6 = document.getElementById("harga_6");
    const h12 = document.getElementById("harga_12");
    const deskripsi = document.getElementById("deskripsi_tipe_sewa");
    if (tipe === "harian") {
      h6.disabled = true;
      h12.disabled = true;
      h6.required = false;
      h12.required = false;
      h6.value = "";
      h12.value = "";
      h6.className =
        "w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold";
      h12.className =
        "w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold";
      if (deskripsi)
        deskripsi.textContent = "Harian Saja: durasi tetap 24 Jam (mutlak).";
    } else {
      h6.disabled = false;
      h12.disabled = false;
      h6.required = true;
      h12.required = true;
      h6.className =
        "w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold";
      h12.className =
        "w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold";
      if (deskripsi)
        deskripsi.textContent =
          "Fleksibel: tersedia pilihan 6 Jam, 12 Jam, dan 24 Jam.";
    }
  }

  async function tambahKomponenTemp() {
    const idBarang = kompPilihCreate;
    const qty = parseInt(document.getElementById("komp_qty").value);
    if (!idBarang || qty < 1) return;
    const dbItem = inv.find((i) => String(i.id) === String(idBarang));
    if (!dbItem) return;
    tempKomponenRef.current.push({
      idBarang: dbItem.id,
      nama: dbItem.nama,
      qty,
    });
    setKompPilihCreate("");
    renderListKomponenTemp();
  }

  function renderListKomponenTemp() {
    const ul = document.getElementById("list_komponen_temp");
    ul.textContent = "";
    if (tempKomponenRef.current.length === 0) {
      const li = document.createElement("li");
      li.className = "text-[var(--text-muted)]";
      li.style.fontStyle = "italic";
      li.textContent = "Belum ada alat.";
      ul.appendChild(li);
      return;
    }
    tempKomponenRef.current.forEach((k, idx) => {
      const li = document.createElement("li");
      li.className = "flex items-center justify-between gap-3";
      li.style.cssText =
        "padding:4px 8px;background:var(--bg-subtle);border:1px solid var(--border-color);border-radius:var(--radius-sm);margin-bottom:4px";
      const span = document.createElement("span");
      span.textContent = `${k.qty}x ${k.nama}`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "text-red-600 font-bold";
      btn.style.cssText =
        "background:none;border:0;cursor:pointer;font-size:13px;padding:2px 6px";
      btn.textContent = "Hapus";
      btn.addEventListener("click", () => window.tempSplice(idx));
      li.appendChild(span);
      li.appendChild(btn);
      ul.appendChild(li);
    });
  }

  async function tambahBarang(e) {
    e.preventDefault();
    const f = e.target;
    const jenis = document.querySelector(
      'input[name="jenis_produk"]:checked',
    ).value;
    const nama = f.nama_barang.value;
    const tipeSewa = f.tipe_sewa.value;
    const h6 = tipeSewa === "harian" ? 0 : parseInt(f.harga_6.value);
    const h12 = tipeSewa === "harian" ? 0 : parseInt(f.harga_12.value);
    const h24 = parseInt(f.harga_24.value);
    const denda = parseInt(f.denda_jam?.value || 0) || 0;
    if (!nama) return notify("Nama produk wajib diisi!", "error");
    if (!h24) return notify("Tarif 24 Jam wajib diisi!", "error");

    const semuaInv = await getInventory();
    let itemBaru = null;

    if (jenis === "satuan") {
      const snInput = f.sn_barang.value;
      let sns = snInput
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s !== "");
      if (sns.length === 0)
        return notify("Minimal masukkan 1 Nomor Seri!", "error");
      if (new Set(sns).size !== sns.length)
        return notify("Ada Nomor Seri kembar!", "error");

      const semuaSN = semuaSNSet(semuaInv);
      const dup = sns.find((s) => semuaSN.has(s));
      if (dup) return notify(`S/N [${dup}] sudah ada di database!`, "error");

      const existing = semuaInv.find(
        (i) =>
          i.jenis === "satuan" && i.nama.toLowerCase() === nama.toLowerCase(),
      );
      if (existing) {
        existing.sns = [...(existing.sns || []), ...sns];
        if (!(await updateInventory([existing])))
          return notify("Gagal menambahkan S/N. Silakan coba lagi.", "error");
        f.reset();
        toggleTipeSewa({ target: { value: "fleksibel" } });
        muat();
        setShowTambah(false);
        return notify(
          `${sns.length} S/N ditambahkan ke produk "${existing.nama}"`,
        );
      }

      itemBaru = {
        jenis,
        nama,
        tipeSewa,
        h6,
        h12,
        h24,
        denda,
        tag: f.tag_barang.value.trim() || "",
      };
      itemBaru.kondisi = f.kondisi_barang.value;
      itemBaru.keterangan = f.keterangan_barang.value || "-";
      itemBaru.sns = sns;
      semuaInv.push(itemBaru);
    } else {
      if (tempKomponenRef.current.length === 0)
        return notify("Paket Bundling minimal 1 komponen!", "error");
      itemBaru = {
        jenis,
        nama,
        tipeSewa,
        h6,
        h12,
        h24,
        denda,
        tag: f.tag_barang.value.trim() || "",
      };
      itemBaru.komponen = [...tempKomponenRef.current];
      tempKomponenRef.current = [];
      renderListKomponenTemp();
      semuaInv.push(itemBaru);
    }
    if (!(await updateInventory([itemBaru])))
      return notify("Gagal menyimpan katalog. Silakan coba lagi.", "error");
    f.reset();
    toggleTipeSewa({ target: { value: "fleksibel" } });
    muat();
    setShowTambah(false);
    notify("Katalog Tersimpan!");
  }

  async function hapusBarang(id) {
    const inv = await getInventory();
    if (
      inv.some(
        (i) =>
          i.jenis === "bundling" &&
          (i.komponen || []).some((k) => k.idBarang == id),
      )
    )
      return notify("Gagal! Alat ini terikat dalam Paket Bundling.", "error");
    if (await konfirm("Yakin hapus produk ini?")) {
      const hasil = await hapusInventory([id]);
      if (!hasil.ok) {
        return notify(
          hasil.code === "INVENTORY_IN_USE"
            ? "Gagal! Produk sudah digunakan dalam transaksi dan tidak dapat dihapus."
            : `Gagal menghapus produk: ${hasil.error}`,
          "error",
        );
      }
      muat();
    }
  }

  async function bukaEdit(id) {
    const inv = await getInventory();
    const item = inv.find((i) => i.id === id);
    if (!item) return;
    setEditId(id);
    setNamaTerbuka(false);
    setTagTerbuka(false);
    setEditItem(item);
    setEditForm({
      nama: item.nama || "",
      tipeSewa: item.tipeSewa || "fleksibel",
      h6: item.h6 || 0,
      h12: item.h12 || 0,
      h24: item.h24 || 0,
      denda: item.denda || 0,
      tag: item.tag || "",
      snBaru: "",
    });
    setEditKomponen(
      item.jenis === "bundling"
        ? JSON.parse(JSON.stringify(item.komponen || []))
        : [],
    );
    setEditKompPilih("");
    setEditKompQty(1);
  }

  // Modal di halaman ini dibuat dengan createPortal sendiri, jadi tidak mewarisi
  // penutupan Escape dari komponen ui/Modal. Satu listener menutup modal teratas.
  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Escape") return;
      if (dupModal) {
        dupModal.resolve(null);
        setDupModal(null);
        return;
      }
      if (snDelModal) return setSnDelModal(null);
      if (kondisiModal) return setKondisiModal(null);
      if (editItem) {
        setNamaTerbuka(false);
        setTagTerbuka(false);
        setEditId(null);
        setEditItem(null);
        setEditKomponen([]);
        return;
      }
      if (showTambah) return tutupTambah();
      if (showExport) return setShowExport(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dupModal, snDelModal, kondisiModal, editItem, showTambah, showExport]);

  function tutupTambah() {
    tempKomponenRef.current = [];
    const ul = document.getElementById("list_komponen_temp");
    if (ul) ul.textContent = "";
    setShowTambah(false);
  }

  function tutupEdit() {
    setNamaTerbuka(false);
    setTagTerbuka(false);
    setEditId(null);
    setEditItem(null);
    setEditKomponen([]);
    setEditKompPilih("");
    setEditKompQty(1);
  }

  function tambahKomponenEdit() {
    const idBarang = editKompPilih;
    const qty = parseInt(editKompQty, 10);
    if (!idBarang || !(qty >= 1)) return;
    const dbItem = inv.find((i) => i.id == idBarang);
    if (!dbItem) return;
    setEditKomponen((prev) => {
      const ada = prev.find((k) => String(k.idBarang) === String(dbItem.id));
      if (ada) {
        return prev.map((k) =>
          String(k.idBarang) === String(dbItem.id)
            ? { ...k, qty: (parseInt(k.qty, 10) || 0) + qty }
            : k,
        );
      }
      return [...prev, { idBarang: dbItem.id, nama: dbItem.nama, qty }];
    });
    setEditKompPilih("");
    setEditKompQty(1);
  }

  async function simpanEdit(e) {
    e.preventDefault();
    const inv = await getInventory();
    const item = inv.find((i) => i.id === editId);
    if (!item) return;
    const namaBaru = (editForm.nama || "").trim();
    if (!namaBaru) return notify("Nama produk wajib diisi!", "error");
    const namaBerubah = namaBaru !== item.nama;
    item.nama = namaBaru;
    if (editForm.tipeSewa !== "harian") {
      item.h6 = parseInt(editForm.h6);
      item.h12 = parseInt(editForm.h12);
    }
    item.h24 = parseInt(editForm.h24);
    item.denda = parseInt(editForm.denda);
    item.tipeSewa = editForm.tipeSewa;
    item.tag = (editForm.tag || "").trim();
    if (item.jenis === "satuan") {
      const text = editForm.snBaru;
      if (text.trim() !== "") {
        let snsBaru = text
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => s !== "");
        const semuaSN = semuaSNSet(inv);
        const dup = snsBaru.find((s) => semuaSN.has(s));
        if (dup)
          return notify(`Gagal! S/N [${dup}] sudah ada di database!`, "error");
        item.sns = [...(item.sns || []), ...snsBaru];
      }
    }
    if (item.jenis === "bundling") {
      if (editKomponen.length < 1)
        return notify("Paket harus punya minimal 1 komponen.", "error");
      if (editKomponen.some((k) => !(parseInt(k.qty, 10) >= 1)))
        return notify("Jumlah tiap komponen minimal 1.", "error");
      item.komponen = editKomponen.map((k) => ({
        idBarang: k.idBarang,
        nama: k.nama,
        qty: parseInt(k.qty, 10),
      }));
    }
    // updateInventory laporError -> event dataError; NotificationProvider sudah
    // menampilkan pesan server (mis. PAKET_IN_USE) persis. Jangan timpa dgn generik.
    if (!(await updateInventory([item]))) return;
    // Nama barang disimpan sebagai salinan di komponen paket; samakan supaya
    // label paket tidak tertinggal typo lama. Isi paket (idBarang+qty) tidak
    // berubah, jadi guard PAKET_IN_USE tidak aktif.
    let paketIkut = 0;
    let paketGagal = false;
    if (namaBerubah) {
      const semua = await getInventory();
      const paketTerkait = semua.filter(
        (i) =>
          i.jenis === "bundling" &&
          (i.komponen || []).some(
            (k) => String(k.idBarang) === String(editId),
          ),
      );
      if (paketTerkait.length) {
        paketTerkait.forEach((p) => {
          p.komponen = (p.komponen || []).map((k) =>
            String(k.idBarang) === String(editId) ? { ...k, nama: namaBaru } : k,
          );
        });
        if (await updateInventory(paketTerkait)) paketIkut = paketTerkait.length;
        else paketGagal = true;
      }
    }
    tutupEdit();
    muat();
    if (paketGagal)
      return notify(
        "Perubahan disimpan, tapi gagal menyamakan nama komponen paket.",
        "error",
      );
    notify(
      paketIkut
        ? `Perubahan disimpan. Nama komponen di ${paketIkut} paket ikut disamakan.`
        : "Perubahan disimpan!",
    );
  }

  // Parser CSV sadar-kutip: field di dalam "..." boleh berisi pemisah; "" = kutip lolos.
  function parseBarisCSV(line, delim) {
    const out = [];
    let cur = "";
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else inQuote = false;
        } else cur += ch;
      } else if (ch === '"') {
        inQuote = true;
      } else if (ch === delim) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out;
  }

  // Deteksi pemisah file: hitung ; vs , DI LUAR kutipan dari baris pertama berisi data.
  function deteksiDelimCSV(line) {
    let semikolon = 0;
    let koma = 0;
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '"') inQuote = false;
      } else if (ch === '"') inQuote = true;
      else if (ch === ";") semikolon++;
      else if (ch === ",") koma++;
    }
    return semikolon > koma ? ";" : ",";
  }

  async function prosesCSV() {
    if (csvLoading) return;
    const file = document.getElementById("file_csv").files[0];
    if (!file) return notify("Pilih file CSV!", "error");
    setCsvLoading(true);
    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const baris = e.target.result.split("\n");
        const delim = deteksiDelimCSV(baris.find((l) => l.trim()) || "");
        const inv = await getInventory();
        const semuaSN = semuaSNSet(inv);
        const rows = [];
        const drop = { format: 0, snKosong: 0, bundling: 0 };

        const header = parseBarisCSV((baris[0] || "").trim(), delim);
        // Sel pertama header diuji longgar: "nama", "Nama Alat", "nama_alat" semua sah.
        // Impor hanya memakai kolom pertama sebagai penanda; kolom lain dibaca
        // berdasarkan posisi, jadi penamaan header bebas.
        const kolomPertama = (header[0] || "").toLowerCase().replace(/[^a-z]/g, "");
        if (kolomPertama !== "nama" && kolomPertama !== "namaalat") {
          setCsvLoading(false);
          return notify("CSV harus punya baris header. Kolom pertama header harus 'nama'. Contoh: nama,tipe sewa,harga 6,...", "error");
        }

        for (let i = 1; i < baris.length; i++) {
          const str = baris[i].trim();
          if (!str) continue;
          const k = parseBarisCSV(str, delim);
          if (k.length >= 8) {
            const bersihkan = (s) => (s || "").trim();
            const nama = bersihkan(k[0]);
            const tipeSewa =
              bersihkan(k[1]).toLowerCase() === "harian"
                ? "harian"
                : "fleksibel";
            const h6 = parseInt(bersihkan(k[2])) || 0;
            const h12 = parseInt(bersihkan(k[3])) || 0;
            const h24 = parseInt(bersihkan(k[4])) || 0;
            const denda = parseInt(bersihkan(k[5])) || 0;
            const snRaw = bersihkan(k[6]);
            let snsArray = [];
            const isBundling = snRaw.toLowerCase().includes("bundling");
            if (snRaw !== "" && !isBundling) {
              snsArray = snRaw
                .split("/")
                .map((s) => s.trim().toUpperCase())
                .filter((s) => s !== "");
            }
            const KONDISI_VALID = [
              "Sangat Baik",
              "Baik",
              "Rusak Ringan",
              "Rusak Berat",
            ];
            const kondisiRaw = bersihkan(k[7]);
            const kondisi =
              KONDISI_VALID.find(
                (v) => v.toLowerCase() === kondisiRaw.toLowerCase(),
              ) || "Baik";
            const keterangan = bersihkan(k[8]) || "-";
            const tag = bersihkan(k[9]) || "";
            if (nama && snsArray.length > 0)
              rows.push({
                nama,
                tipeSewa,
                h6,
                h12,
                h24,
                denda,
                sns: snsArray,
                kondisi,
                keterangan,
                tag,
              });
            else if (isBundling) drop.bundling++;
            else if (nama) drop.snKosong++;
          } else {
            drop.format++;
          }
        }

        const rincian = () => {
          const bagian = [];
          if (drop.format > 0) bagian.push(`${drop.format} baris format salah`);
          if (drop.snKosong > 0) bagian.push(`${drop.snKosong} tanpa S/N`);
          if (drop.bundling > 0) bagian.push(`${drop.bundling} baris bundling`);
          return bagian.join(", ");
        };

        if (rows.length === 0) {
          const rinc = rincian();
          return notify(
            rinc
              ? `Tidak ada data yang diimpor. ${rinc}.`
              : "Gagal. Pastikan file CSV sesuai format.",
            "error",
          );
        }

        const dupSNs = rows.flatMap((r) =>
          r.sns.filter((s) => semuaSN.has(s)),
        );
        const uniqueDups = [...new Set(dupSNs)];
        let dupAction = null;

        if (uniqueDups.length > 0) {
          const detailData = rows
            .map((r) => {
              const dupSNs = r.sns.filter((s) => semuaSN.has(s));
              if (dupSNs.length === 0) return null;
              const existingItem = inv.find(
                (x) =>
                  x.jenis === "satuan" &&
                  x.sns?.some((s) => dupSNs.includes(s)),
              );
              return {
                produk: r.nama,
                sn: dupSNs,
                adaDi: existingItem?.nama || "-",
              };
            })
            .filter(Boolean);

          const firstChoice = await new Promise((resolve) => {
            setDupModal({ detail: detailData, resolve, stage: "intro" });
          });
          if (!firstChoice) return;
          dupAction = firstChoice;

          if (firstChoice === "skip") {
            rows.forEach((r) => {
              r.sns = r.sns.filter((s) => !semuaSN.has(s));
            });
          }
        }

        let jml = 0;
        const byId = new Map();
        rows.forEach((r, i) => {
          if (r.sns.length === 0) return;
          const existing = inv.find(
            (x) =>
              x.jenis === "satuan" &&
              x.nama.toLowerCase() === r.nama.toLowerCase(),
          );
          if (existing) {
            existing.sns = [...new Set([...(existing.sns || []), ...r.sns])];
            byId.set(existing.id, existing);
          } else {
            const itemBaru = {
              jenis: "satuan",
              nama: r.nama,
              tipeSewa: r.tipeSewa,
              kondisi: r.kondisi,
              keterangan: r.keterangan,
              tag: r.tag,
              h6: r.h6,
              h12: r.h12,
              h24: r.h24,
              denda: r.denda,
              sns: r.sns,
            };
            inv.push(itemBaru);
            byId.set(itemBaru, itemBaru);
          }
          jml++;
        });

        const dupInfo =
          uniqueDups.length > 0
            ? ` (${uniqueDups.length} S/N duplikat ${
                dupAction === "skip" ? "diabaikan" : "tetap dimasukkan"
              })`
            : "";

        if (jml > 0) {
          if (!(await updateInventory([...byId.values()])))
            return notify("Gagal mengimpor CSV. Silakan coba lagi.", "error");
          muat();
          const rinc = rincian();
          notify(
            `SUKSES! ${jml} alat diimpor.${dupInfo}${rinc ? ` (${rinc})` : ""}`,
          );
          document.getElementById("file_csv").value = "";
        } else {
          const rinc = rincian();
          notify(
            `Tidak ada data yang diimpor.${dupInfo}${rinc ? ` ${rinc}.` : ""}`,
            "error",
          );
        }
      } finally {
        setCsvLoading(false);
      }
    };
    reader.readAsText(file);
  }

  function downloadTemplateCSV() {
    let csv =
      "nama,TipeSewa(fleksibel/harian),Harga6J,Harga12J,Harga24J,Denda/Jam,NomorSeri(/),Kondisi,Keterangan,Tag Kategori\n";
    csv +=
      '"Sony A7III",fleksibel,75000,125000,150000,15000,"SN-001/SN-002","Sangat Baik","Body + Kit Lens","Kamera Sony"\n';
    csv +=
      '"Tripod Carbon",harian,0,0,25000,5000,"SN-003","Baik","Tripod ringan carbon",""\n';
    unduhCSV(csv, "Template_CSV_Sewara.csv");
  }

  async function hapusSN() {
    if (!snDelModal || snDelModal.selected.length === 0) return;
    const inv = await getInventory();
    const item = inv.find((i) => i.id === snDelModal.id);
    if (!item) return;
    item.sns = item.sns.filter((s) => !snDelModal.selected.includes(s));
    if (!(await updateInventory([item])))
      return notify("Gagal menghapus S/N. Silakan coba lagi.", "error");
    setSnDelModal(null);
    muat();
    notify(
      `${snDelModal.selected.length} S/N berhasil dihapus dari "${item.nama}"`,
    );
  }

  async function exportDataBarang() {
    const inv = await getInventory();
    // Format identik template 10 kolom (tanpa Jenis) — round-trip export->import aman.
    let csv =
      "nama,TipeSewa(fleksibel/harian),Harga6J,Harga12J,Harga24J,Denda/Jam,NomorSeri(/),Kondisi,Keterangan,Tag Kategori\n";
    inv.forEach((i) => {
      const tag = i.tag || "";
      if (i.jenis === "satuan") {
        let sns = (i.sns || []).join("/");
        csv += `"${i.nama}","${i.tipeSewa}",${i.h6},${i.h12},${i.h24},${i.denda},"${sns}","${i.kondisi || "Baik"}","${i.keterangan || "-"}","${tag}"\n`;
      } else {
        let kompStr = (i.komponen || [])
          .map((k) => `${k.qty}x ${k.nama}`)
          .join(", ");
        csv += `"${i.nama}","${i.tipeSewa}",${i.h6},${i.h12},${i.h24},${i.denda},"Bundling: ${kompStr}","-","-","${tag}"\n`;
      }
    });
    unduhCSV(csv, `Katalog_Sewara.csv`);
  }

  useEffect(() => {
    window.tempSplice = (idx) => {
      tempKomponenRef.current.splice(idx, 1);
      renderListKomponenTemp();
    };
  }, []);

  if (loading) return <LoadingOverlay />;
  if (gagal) return <ErrorMuat onRetry={muat} />;

  return (
    <div className="min-h-full bg-[var(--bg-body)]">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Daftar Katalog Produk</h2>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="relative w-full sm:w-72">
            <input
              type="search"
              value={kataKunci}
              onChange={(e) => setKataKunci(e.target.value)}
              placeholder="Cari nama / tag / S/N / keterangan..."
              aria-label="Cari inventaris"
              className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 pr-9 text-sm text-[var(--text-primary)]"
            />
            {kataKunci && (
              <button
                type="button"
                onClick={() => setKataKunci("")}
                aria-label="Bersihkan pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 border-0 bg-transparent px-1 text-lg leading-none text-[var(--text-secondary)]"
              >
                ×
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowTambah(true);
              setTabTambah("manual");
            }}
            className="rounded-lg border-0 bg-[#7181E0] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5d6fcc]"
          >
            Tambah Produk
          </button>
          <button
            type="button"
            onClick={() => setShowExport(true)}
            className="rounded-lg border-0 bg-[var(--bg-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--border-color)]"
          >
            Export Katalog
          </button>
          <button
            type="button"
            onClick={() => setTampilkanKosong((v) => !v)}
            className={`rounded-lg border-0 px-4 py-2 text-sm font-semibold transition-colors ${tampilkanKosong ? "bg-[var(--text-secondary)] text-white hover:opacity-90" : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--border-color)]"}`}
            title="Tampilkan/sembunyikan produk dengan total stok 0"
          >
            Tampilkan yang kosong
          </button>
        </div>
      </div>

      {typeof document !== "undefined" &&
        showTambah &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            onClick={() => tutupTambah()}
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-color)] px-6 pb-4 pt-6">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setTabTambah("manual")}
                    className={`rounded-lg border-0 px-3 py-2 text-sm font-semibold transition-colors ${tabTambah === "manual" ? "bg-[#7181E0] hover:bg-[#5d6fcc] text-white" : "bg-[var(--bg-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}
                  >
                    Tambah Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => setTabTambah("import")}
                    className={`rounded-lg border-0 px-3 py-2 text-sm font-semibold transition-colors ${tabTambah === "import" ? "bg-[#7181E0] hover:bg-[#5d6fcc] text-white" : "bg-[var(--bg-subtle)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}
                  >
                    Import CSV
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => tutupTambah()}
                  aria-label="Tutup"
                  className="rounded-lg border-0 bg-transparent hover:bg-[var(--bg-subtle)] px-2 py-2 text-xl text-[var(--text-secondary)] transition-colors"
                >
                  &times;
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 pb-6">
                {tabTambah === "manual" ? (
                  <form onSubmit={tambahBarang} className="space-y-3">
                    <div className="flex items-center gap-5 rounded-lg border-2 border-solid border-[#7181E0] bg-[#7181E0]/10 p-4">
                      <label
                        className="text-sm font-semibold"
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="radio"
                          name="jenis_produk"
                          value="satuan"
                          defaultChecked
                          onChange={toggleJenis}
                        />{" "}
                        Alat Satuan
                      </label>
                      <label
                        className="text-sm font-semibold"
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="radio"
                          name="jenis_produk"
                          value="bundling"
                          onChange={toggleJenis}
                        />{" "}
                        Paket/Bundling
                      </label>
                    </div>
                    <div className="space-y-1">
                      <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                        Nama Produk
                      </label>
                      <input
                        name="nama_barang"
                        required
                        className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 mt-2"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                        Tag Kategori{" "}
                        <span className="text-xs text-[var(--text-muted)]">
                          (opsional)
                        </span>
                      </label>
                      <input
                        name="tag_barang"
                        list="tag_saran"
                        className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 mt-2"
                        placeholder="Cth: Kamera Sony"
                      />
                      <datalist id="tag_saran">
                        {[
                          ...new Set(
                            inv
                              .map((i) => (i.tag || "").trim())
                              .filter(Boolean),
                          ),
                        ]
                          .sort()
                          .map((t) => (
                            <option key={t} value={t} />
                          ))}
                      </datalist>
                    </div>
                    <div
                      id="area_satuan"
                      className="grid grid-cols-1 gap-4 rounded-lg border-2 border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 sm:grid-cols-2"
                    >
                      <div>
                        <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-[#7181E0]">
                          Nomor Seri
                        </label>
                        <p className="text-xs text-[var(--text-muted)] mb-2">
                          Pisahkan dgn koma.
                        </p>
                        <textarea
                          name="sn_barang"
                          rows={3}
                          className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60"
                          placeholder="SN-01, SN-02..."
                        />
                      </div>
                      <div
                        className="flex-col"
                        style={{ gap: "var(--space-3)" }}
                      >
                        <div>
                          <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                            Kondisi
                          </label>
                          <select
                            name="kondisi_barang"
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 mt-2"
                          >
                            <option value="Sangat Baik">Sangat Baik</option>
                            <option value="Baik">Baik</option>
                            <option value="Cukup">Cukup</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                            Keterangan
                          </label>
                          <input
                            name="keterangan_barang"
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 mt-2"
                            placeholder="Cth: Tas lengkap"
                          />
                        </div>
                      </div>
                    </div>
                    <div
                      id="area_bundling"
                      className="rounded-lg border-2 border-solid border-[#F89774] bg-[#F89774]/10 p-4"
                      style={{ display: "none" }}
                    >
                      <label
                        className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary mb-2"
                        style={{ color: "var(--color-warning-text)" }}
                      >
                        Komponen Paket
                      </label>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex-1 min-w-0">
                          <SearchableSelect
                            options={inv
                              .filter((i) => i.jenis === "satuan")
                              .map((i) => ({
                                value: String(i.id),
                                label: i.nama,
                                tag: i.tag,
                              }))}
                            value={kompPilihCreate}
                            onChange={setKompPilihCreate}
                            placeholder="-- Pilih komponen --"
                          />
                        </div>
                        <input
                          type="number"
                          id="komp_qty"
                          className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60"
                          style={{ width: 80 }}
                          placeholder="Qty"
                          min="1"
                          defaultValue={1}
                        />
                        <button
                          type="button"
                          onClick={tambahKomponenTemp}
                          className="rounded-lg border-0 bg-[#F89774] hover:bg-[#e67d5a] px-4 py-2 text-sm font-semibold text-white transition-colors"
                        >
                          Tambah
                        </button>
                      </div>
                      <ul
                        id="list_komponen_temp"
                        className="flex flex-col gap-1 rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-sm"
                        style={{ minHeight: 50 }}
                      />
                    </div>
                    <div className="rounded-lg border-2 border-solid border-[#7181E0] bg-[#7181E0]/10 p-4">
                      <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary mb-2">
                        Tipe Sewa & Harga
                      </label>
                      <select
                        name="tipe_sewa"
                        id="tipe_sewa"
                        onChange={toggleTipeSewa}
                        className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 mb-3 font-semibold"
                      >
                        <option value="fleksibel">Fleksibel</option>
                        <option value="harian">Harian Saja</option>
                      </select>
                      <p
                        id="deskripsi_tipe_sewa"
                        className="text-xs text-[var(--text-muted)] mb-3"
                      >
                        Fleksibel: tersedia pilihan 6 Jam, 12 Jam, dan 24 Jam.
                      </p>
                      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div>
                          <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                            Tarif 6 Jam
                          </label>
                          <input
                            type="number"
                            name="harga_6"
                            id="harga_6"
                            required
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold"
                          />
                        </div>
                        <div>
                          <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary">
                            Tarif 12 Jam
                          </label>
                          <input
                            type="number"
                            name="harga_12"
                            id="harga_12"
                            required
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold"
                          />
                        </div>
                        <div>
                          <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-[#7181E0]">
                            Tarif 24 Jam
                          </label>
                          <input
                            type="number"
                            name="harga_24"
                            id="harga_24"
                            required
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold"
                          />
                        </div>
                        <div>
                          <label
                            className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-text-secondary"
                            style={{ color: "var(--color-danger-text)" }}
                          >
                            Denda / Jam
                          </label>
                          <input
                            type="number"
                            name="denda_jam"
                            id="denda_jam"
                            required
                            className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-lg font-bold"
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg border-0 bg-[#7181E0] hover:bg-[#5d6fcc] px-4 py-2 text-base font-semibold text-white transition-colors w-full"
                    >
                      Simpan Produk
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-xs font-mono overflow-x-auto whitespace-nowrap mb-3">
                      <strong>10 Kolom:</strong> NamaAlat, TipeSewa, Harga6J,
                      Harga12J, Harga24J, Denda/Jam, NomorSeri(/), Kondisi,
                      Keterangan, Tag Kategori
                    </div>
                    <div className="flex items-center flex-wrap gap-3">
                      <input
                        type="file"
                        id="file_csv"
                        accept=".csv"
                        className="w-full rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20 disabled:cursor-not-allowed disabled:bg-[var(--bg-subtle)] disabled:opacity-60 text-sm flex-1 min-w-0"
                      />
                      <button
                        type="button"
                        onClick={prosesCSV}
                        disabled={csvLoading}
                        className="rounded-lg border-0 bg-[#579171] hover:bg-[#447057] px-4 py-2 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {csvLoading ? "Mengunggah..." : "Upload"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={downloadTemplateCSV}
                      className="rounded-lg border-2 border-solid border-[#7181E0] bg-[#7181E0]/10 px-4 py-2 text-sm font-semibold text-[#7181E0] hover:bg-[#7181E0]/20 transition-colors w-full mt-3"
                    >
                      Download Template CSV
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {typeof document !== "undefined" &&
        showExport &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            onClick={() => setShowExport(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-color)] px-6 pb-4 pt-6">
                <h3 className="text-lg font-semibold">Export Data</h3>
                <button
                  type="button"
                  onClick={() => setShowExport(false)}
                  aria-label="Tutup"
                  className="rounded-lg border-0 bg-transparent hover:bg-[var(--bg-subtle)] px-2 py-2 text-xl text-[var(--text-secondary)] transition-colors"
                >
                  &times;
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-3">
                <p className="text-sm text-[var(--text-secondary)]">
                  Unduh daftar inventaris (semua produk) ke file CSV.
                </p>
                <button
                  type="button"
                  onClick={exportDataBarang}
                  className="rounded-lg border-0 bg-[#F89774] hover:bg-[#e67d5a] px-4 py-2 text-sm font-semibold text-white transition-colors w-full"
                >
                  Download Inventaris (CSV)
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <div className="overflow-x-auto rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-lg">
        <table
          className="w-full min-w-[720px] border-collapse text-left text-sm text-[var(--text-primary)]"
          style={{ whiteSpace: "nowrap" }}
        >
          <thead className="bg-[var(--bg-subtle)] text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
            <tr>
              <th className="border-b border-[var(--border-color)] px-4 py-3">Jenis</th>
              <th className="border-b border-[var(--border-color)] px-4 py-3">Produk</th>
              <th className="border-b border-[var(--border-color)] px-4 py-3">
                Tarif & Denda
              </th>
              <th
                className="border-b border-[var(--border-color)] px-4 py-3"
                style={{ textAlign: "center" }}
              >
                Stok (Tersedia/Total)
              </th>
              <th
                className="border-b border-[var(--border-color)] px-4 py-3"
                style={{ textAlign: "center" }}
              >
                Opsi
              </th>
            </tr>
          </thead>
          <tbody>
            {inv.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="text-[var(--text-muted)]"
                  style={{
                    textAlign: "center",
                    padding: "48px 16px",
                    fontStyle: "italic",
                  }}
                >
                  Belum ada data inventaris.
                </td>
              </tr>
            )}
            {inv.length > 0 &&
              (() => {
                let kosongTersembunyi = 0;
                if (!tampilkanKosong)
                  kosongTersembunyi = inv.filter(
                    (i) => totalDimiliki(i, inv) === 0,
                  ).length;
                return kosongTersembunyi > 0 && kosongTersembunyi === inv.length
                  ? [
                      <tr key="kosong-semua">
                        <td
                          colSpan={5}
                          className="text-[var(--text-muted)]"
                          style={{
                            textAlign: "center",
                            padding: "48px 16px",
                            fontStyle: "italic",
                          }}
                        >
                          Semua produk kosong (stok 0). Aktifkan &quot;Tampilkan
                          yang kosong&quot;.
                        </td>
                      </tr>,
                    ]
                  : null;
              })()}
            {(() => {
              // Render-scope filter: jangan mutasi state inv (Del/edit/muat pakai inv penuh).
              const pencarian = kataKunciDebounce.trim().toLocaleLowerCase();
              const invCari = pencarian
                ? inv.filter((i) => {
                    const cocok = [i.nama, i.tag, i.keterangan, ...(i.sns || [])]
                      .some((nilai) => String(nilai || "").toLocaleLowerCase().includes(pencarian));
                    return cocok;
                  })
                : inv;
              const invTampil = pencarian
                ? invCari
                : tampilkanKosong
                  ? inv
                  : inv.filter((i) => totalDimiliki(i, inv) > 0);
              if (pencarian && invTampil.length === 0) {
                return (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
                      Tidak ada barang yang cocok dengan pencarian.
                    </td>
                  </tr>
                );
              }
              const indikatorCari = pencarian ? (
                <tr>
                  <td colSpan={5} className="px-4 py-2 text-xs text-[var(--text-secondary)]">
                    {invTampil.length} hasil
                    <button type="button" onClick={() => setKataKunci("")} className="ml-2 border-0 bg-transparent text-[var(--text-primary)] underline">
                      Bersihkan
                    </button>
                  </td>
                </tr>
              ) : null;
              const tagSet = [
                ...new Set(
                  invTampil.map((i) => (i.tag || "").trim()).filter(Boolean),
                ),
              ].sort();
              const kelompok = tagSet.map((t) => ({
                tag: t,
                items: invTampil.filter((i) => (i.tag || "").trim() === t),
              }));
              kelompok.push({
                tag: "Tanpa Tag",
                items: invTampil.filter((i) => !(i.tag || "").trim()),
              });
              let globalIdx = 0;
              return [indikatorCari, ...kelompok
                .filter((k) => k.items.length > 0)
                .flatMap((kel) => [
                  <tr key={`${kel.tag}-hdr`} className="bg-[var(--bg-subtle)]">
                    <td
                      colSpan={5}
                      className="px-4 py-3 text-sm font-bold text-[var(--text-primary)]"
                    >
                      <Image
                        src="/icons/tag.png"
                        width={14}
                        height={14}
                        alt=""
                        className="mr-1 inline-block align-middle"
                      />{" "}
                      {kel.tag}{" "}
                      <span className="ml-1 inline-flex items-center rounded-md bg-[var(--bg-subtle)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)]">
                        {kel.items.length}
                      </span>
                    </td>
                  </tr>,
                  ...kel.items.map((item) => {
                    const currentIdx = globalIdx++;
                    const stok = getStok(item, inv);
                    const badgeJenis =
                      item.jenis === "satuan" ? "Satuan" : "Bundling";
                    const badgeKelas =
                      item.jenis === "satuan"
                        ? "inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                        : "inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800";
                    const isEven = currentIdx % 2 === 0;
                    return (
                      <tr
                        key={item.id}
                        className="border-b border-[var(--border-color)] transition-colors hover:bg-[var(--bg-subtle)]"
                        style={{
                          backgroundColor: isEven ? "var(--bg-surface)" : "var(--bg-subtle)",
                        }}
                      >
                        <td style={{ padding: "8px 12px" }}>
                          <span className={badgeKelas}>{badgeJenis}</span>
                        </td>
                        <td
                          className="text-sm"
                          style={{ padding: "8px 12px", lineHeight: 1.25 }}
                        >
                          <strong>{item.nama}</strong>
                          <br />
                          <span className="text-xs text-[var(--text-muted)]">
                            {item.keterangan || "-"}
                          </span>
                        </td>
                        <td style={{ padding: "8px 12px" }}>
                          {item.tipeSewa === "harian" ? (
                            <>
                              <span
                                className="inline-flex items-center rounded px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800"
                                style={{ fontSize: 10, padding: "1px 6px" }}
                              >
                                HARIAN
                              </span>
                              <br />
                              <span
                                className="text-xs"
                                style={{
                                  lineHeight: 1.8,
                                  color: "var(--text-secondary)",
                                }}
                              >
                                Tarif:{" "}
                                <strong className="text-sm font-bold text-[var(--text-primary)]">
                                  {formatRupiah(item.h24)}
                                </strong>
                              </span>
                            </>
                          ) : (
                            <span
                              className="text-xs"
                              style={{
                                lineHeight: 1.8,
                                color: "var(--text-secondary)",
                              }}
                            >
                              6J:{" "}
                              <strong className="text-sm text-[var(--text-primary)]">
                                {formatRupiah(item.h6)}
                              </strong>
                              <br />
                              12J:{" "}
                              <strong className="text-sm font-bold text-[var(--text-primary)]">
                                {formatRupiah(item.h12)}
                              </strong>
                              <br />
                              24J:{" "}
                              <strong className="text-sm font-bold text-[var(--text-primary)]">
                                {formatRupiah(item.h24)}
                              </strong>
                            </span>
                          )}
                        </td>
                        <td
                          style={{
                            padding: "8px 12px",
                            textAlign: "center",
                            verticalAlign: "middle",
                          }}
                        >
                          {(() => {
                            const total = totalDimiliki(item, inv);
                            const warna =
                              total === 0
                                ? "var(--text-muted)"
                                : stok > 0
                                  ? "#059669"
                                  : "#dc2626";
                            return (
                              <span
                                className="text-lg font-bold"
                                style={{ color: warna }}
                              >
                                {stok}
                                <span
                                  className="text-xs font-normal"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {" "}
                                  / {total}
                                </span>{" "}
                                {item.jenis === "satuan" ? "Unit" : "Paket"}
                              </span>
                            );
                          })()}
                          {item.jenis === "satuan" &&
                            item.sns &&
                            item.sns.length > 0 && (
                              <div
                                style={{
                                  maxWidth: 150,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  fontSize: 10,
                                  color: "var(--text-muted)",
                                }}
                              >
                                {item.sns.map((s, si) => {
                                  const k = kondisiUnit(item, s);
                                  const warna =
                                    k === "maintenance"
                                      ? "#dc2626"
                                      : k === "bermasalah"
                                        ? "#ea580c"
                                        : "var(--text-muted)";
                                  return (
                                    <span key={s}>
                                      {si > 0 && ", "}
                                      <span
                                        style={{ color: warna }}
                                        title={catatanUnit(item, s) || undefined}
                                      >
                                        {s}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          {item.jenis === "bundling" && item.komponen && (
                            <div
                              style={{
                                maxWidth: 150,
                                whiteSpace: "normal",
                                fontSize: 9,
                                color: "var(--text-muted)",
                              }}
                            >
                              (
                              {item.komponen
                                .map((k) => `${k.qty}x ${k.nama}`)
                                .join(", ")}
                              )
                            </div>
                          )}
                        </td>
                        <td
                          style={{ padding: "8px 12px", textAlign: "center" }}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => bukaEdit(item.id)}
                              className="rounded-lg border-0 bg-[#7181E0] px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#5d6fcc] focus:outline-none focus:ring-2 focus:ring-[#7181E0]/40"
                            >
                              Edit
                            </button>
                            {item.jenis === "satuan" && item.sns?.length > 0 && (
                              <button
                                type="button"
                                onClick={() => bukaKondisi(item)}
                                className="rounded-lg border-0 bg-amber-500 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                              >
                                Kondisi
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  item.jenis === "satuan" &&
                                  item.sns?.length > 0
                                )
                                  setSnDelModal({
                                    id: item.id,
                                    nama: item.nama,
                                    sns: [...item.sns],
                                    selected: [],
                                  });
                                else hapusBarang(item.id);
                              }}
                              className="rounded-lg border-0 bg-[#F04438] px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#d03a2f] focus:outline-none focus:ring-2 focus:ring-[#F04438]/40"
                            >
                              Del
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }),
                ])];
            })()}
          </tbody>
        </table>
      </div>

      {/* Modal Duplikat SN */}
      {typeof document !== "undefined" &&
        dupModal &&
        createPortal(
          <div
            onClick={() => {
              dupModal.resolve(null);
              setDupModal(null);
            }}
            className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div onClick={(e) => e.stopPropagation()}>
              {dupModal.stage === "intro" ? (
                <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-6 shadow-2xl">
                  <p className="text-center text-base font-semibold mb-2">
                    Ditemukan {dupModal.detail.length} produk dengan Serial
                    Number duplikat.
                  </p>
                  <div className="flex items-center justify-center gap-3 mt-6">
                    <button
                      type="button"
                      onClick={() => {
                        setDupModal({ ...dupModal, stage: "detail" });
                      }}
                      className="inline-flex items-center justify-center rounded-lg px-4 py-2 font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 bg-blue-600 text-white hover:bg-blue-700"
                    >
                      Lihat Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        dupModal.resolve(null);
                        setDupModal(null);
                      }}
                      className="inline-flex items-center justify-center rounded-lg px-4 py-2 font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-brand focus:ring-offset-2 border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl">
                  <div className="flex items-center justify-between border-b border-solid border-[var(--border-color)] px-6 pb-4 pt-6">
                    <h3 className="text-lg font-semibold">
                      Detail S/N Duplikat
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        dupModal.resolve(null);
                        setDupModal(null);
                      }}
                      className="rounded-lg border-0 bg-transparent hover:bg-[var(--bg-subtle)] px-2 py-2 text-xl text-[var(--text-secondary)] transition-colors"
                    >
                      &times;
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto px-6 pb-6">
                    <div className="rounded-xl border-2 border-solid border-[var(--border-color)] overflow-x-auto mb-4">
                      <table className="w-full min-w-[640px] border-collapse text-sm">
                        <thead className="bg-[var(--bg-subtle)]">
                          <tr>
                            <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] text-left">
                              Produk (CSV)
                            </th>
                            <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] text-left">
                              S/N Duplikat
                            </th>
                            <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] text-left">
                              Sudah Ada di
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {dupModal.detail.map((d, i) => (
                            <tr key={i} className="bg-[var(--bg-surface)] even:bg-[var(--bg-subtle)]">
                              <td className="px-4 py-3 font-semibold">
                                {d.produk}
                              </td>
                              <td className="px-4 py-3 text-xs text-red-600">
                                {d.sn.join(", ")}
                              </td>
                              <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                                {d.adaDi}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-center gap-3 mt-6 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          dupModal.resolve("skip");
                          setDupModal(null);
                        }}
                        className="rounded-lg border-0 bg-[#7181E0] hover:bg-[#5d6fcc] px-4 py-2 text-sm font-semibold text-white transition-colors"
                      >
                        Jangan Masukkan Duplikat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dupModal.resolve("force");
                          setDupModal(null);
                        }}
                        className="rounded-lg border-0 bg-[#F04438] hover:bg-[#d03a2f] px-4 py-2 text-sm font-semibold text-white transition-colors"
                      >
                        Tetap Masukkan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dupModal.resolve(null);
                          setDupModal(null);
                        }}
                        className="rounded-lg border-0 bg-[var(--bg-subtle)] hover:bg-[var(--border-color)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      {/* Modal Hapus S/N */}
      {typeof document !== "undefined" &&
        snDelModal &&
        createPortal(
          <div
            onClick={() => setSnDelModal(null)}
            className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-color)] px-6 pb-4 pt-6">
                <h3 className="text-lg font-semibold">
                  Hapus S/N - {snDelModal.nama}
                </h3>
                <button
                  type="button"
                  onClick={() => setSnDelModal(null)}
                  className="rounded-lg border-0 bg-transparent hover:bg-[var(--bg-subtle)] px-2 py-2 text-xl text-[var(--text-secondary)] transition-colors"
                >
                  &times;
                </button>
              </div>
              <div className="p-6">
                <p className="text-sm text-[var(--text-secondary)] mb-3">
                  Centang S/N yang ingin dihapus:
                </p>
                <div className="max-h-60 overflow-y-auto">
                  {snDelModal.sns.map((s) => (
                    <label
                      key={s}
                      className="flex items-center gap-3 border-b border-solid border-[var(--border-color)] py-2.5 px-4 text-sm cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={snDelModal.selected.includes(s)}
                        onChange={() => {
                          const sel = snDelModal.selected;
                          setSnDelModal({
                            ...snDelModal,
                            selected: sel.includes(s)
                              ? sel.filter((x) => x !== s)
                              : [...sel, s],
                          });
                        }}
                        className="h-4 w-4 accent-[#F04438]"
                      />
                      <span style={{ fontFamily: "ui-monospace, monospace" }}>
                        {s}
                      </span>
                    </label>
                  ))}
                </div>
                {snDelModal.selected.length > 0 && (
                  <p className="text-xs text-red-600 mt-2">
                    {snDelModal.selected.length} S/N terpilih
                  </p>
                )}
                <div className="flex items-center gap-3 mt-6">
                  <button
                    type="button"
                    onClick={hapusSN}
                    disabled={snDelModal.selected.length === 0}
                    className="rounded-lg border-0 bg-[#F04438] hover:bg-[#d03a2f] px-4 py-2 text-sm font-semibold text-white transition-colors flex-1"
                  >
                    Hapus{" "}
                    {snDelModal.selected.length > 0
                      ? `(${snDelModal.selected.length})`
                      : ""}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnDelModal(null)}
                    className="rounded-lg border-0 bg-[var(--bg-subtle)] hover:bg-[var(--border-color)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors flex-1"
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal Kondisi per-S/N */}
      {typeof document !== "undefined" &&
        kondisiModal &&
        createPortal(
          <div
            onClick={() => setKondisiModal(null)}
            className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-color)] p-6">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    Kondisi Unit
                  </h2>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                    {kondisiModal.nama}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKondisiModal(null)}
                  className="border-0 bg-transparent text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
                  aria-label="Tutup"
                >
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <div className="max-h-[60vh] flex-1 overflow-y-auto p-6">
                <p className="mb-6 text-sm text-[var(--text-secondary)]">
                  Pilih kondisi unit sebelum dikembalikan oleh penyewa:
                </p>
                <div className="space-y-4">
                  {kondisiModal.sns.map((s) => {
                    const d = kondisiModal.draft[s] || {
                      kondisi: "baik",
                      catatan: "",
                    };
                    return (
                      <div
                        key={s}
                        className="rounded-lg border border-[var(--border-color)] p-4 transition hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex flex-1 items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-100">
                              <span className="text-sm font-semibold text-indigo-600">
                                {inisialSN(s)}
                              </span>
                            </div>
                            <div>
                              <p className="text-sm font-medium text-[var(--text-primary)]">
                                Unit {s}
                              </p>
                              <p className="text-xs text-[var(--text-muted)]">Serial: {s}</p>
                            </div>
                          </div>
                          <div className="w-32">
                            <select
                              value={d.kondisi}
                              onChange={(e) =>
                                setKondisiModal({
                                  ...kondisiModal,
                                  draft: {
                                    ...kondisiModal.draft,
                                    [s]: { ...d, kondisi: e.target.value },
                                  },
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              {opsiKondisi(userRole).map((o) => (
                                <option key={o.value} value={o.value}>
                                  {labelKondisi(o)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        {d.kondisi === "bermasalah" && (
                          <input
                            value={d.catatan}
                            onChange={(e) =>
                              setKondisiModal({
                                ...kondisiModal,
                                draft: {
                                  ...kondisiModal.draft,
                                  [s]: { ...d, catatan: e.target.value },
                                },
                              })
                            }
                            placeholder="Catatan masalah (wajib)..."
                            className="mt-2 w-full rounded-md border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                {(() => {
                  const r = ringkasKondisi(
                    kondisiModal.sns.map(
                      (s) => kondisiModal.draft[s] || { kondisi: "baik" },
                    ),
                  );
                  return (
                    <div className="mt-6 rounded-lg border border-indigo-100 bg-indigo-50 p-4">
                      <p className="mb-3 text-xs font-semibold text-indigo-900">
                        Ringkasan Kondisi
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">Baik</p>
                          <p className="text-lg font-bold text-green-600">
                            {r.baik}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">
                            Bermasalah
                          </p>
                          <p className="text-lg font-bold text-yellow-600">
                            {r.bermasalah}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="mb-1 text-xs text-indigo-700">
                            Maintenance
                          </p>
                          <p className="text-lg font-bold text-orange-600">
                            {r.maintenance}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="flex gap-3 border-t border-[var(--border-color)] bg-[var(--bg-subtle)] px-6 py-4">
                <button
                  type="button"
                  onClick={() => setKondisiModal(null)}
                  className="flex-1 rounded-lg border border-[var(--border-color)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={simpanKondisi}
                  className="flex-1 rounded-lg border-0 bg-[#579171] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#447057]"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal Edit */}
      {typeof document !== "undefined" &&
        editItem &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
            <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border-color)] px-6 pb-4 pt-5">
                <h3 className="text-lg font-semibold">Edit Produk</h3>
                <button type="button" onClick={tutupEdit} aria-label="Tutup" className="rounded-lg border-0 bg-transparent px-2 py-2 text-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)]">
                  &times;
                </button>
              </div>
              <form onSubmit={simpanEdit} className="flex-1 space-y-[18px] overflow-y-auto px-6 py-5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="edit-nama" className="text-[12.5px] font-medium text-[var(--text-secondary)]">Nama</label>
                  <div className="relative">
                    <input id="edit-nama" ref={namaInputRef} value={editForm.nama || ""} onChange={(e) => setEditForm((f) => ({ ...f, nama: e.target.value }))} readOnly={!namaTerbuka} maxLength={120} aria-describedby={namaTerbuka ? "edit-nama-catatan" : undefined} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 pr-12 text-sm font-semibold text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" />
                    <button type="button" onClick={() => {
                      if (namaTerbuka) {
                        if (!editForm.nama.trim()) return;
                        setNamaTerbuka(false);
                      } else {
                        setNamaTerbuka(true);
                        requestAnimationFrame(() => namaInputRef.current?.focus());
                      }
                    }} aria-label="Ubah nama produk" aria-pressed={namaTerbuka} title={namaTerbuka ? "Kunci nama" : "Ubah nama produk"} className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg border-0 bg-transparent text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]">
                      {namaTerbuka ? <span aria-hidden="true">✓</span> : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>}
                    </button>
                  </div>
                  {namaTerbuka && <p id="edit-nama-catatan" className="text-[11px] leading-snug text-[var(--text-secondary)]">Nama di riwayat transaksi & invoice yang sudah ada tidak ikut berubah. Nama komponen di paket yang memakai barang ini disamakan otomatis.</p>}
                </div>
                <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5 sm:col-span-2"><label htmlFor="edit-tag" className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tag Kategori</label><div className="relative"><input id="edit-tag" ref={tagInputRef} value={editForm.tag} list="tag_saran" onChange={(e) => setEditForm({ ...editForm, tag: e.target.value })} readOnly={!tagTerbuka} maxLength={60} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 pr-12 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" placeholder="Cth: Kamera Sony" /><button type="button" onClick={() => { if (tagTerbuka) { setTagTerbuka(false); } else { setTagTerbuka(true); requestAnimationFrame(() => tagInputRef.current?.focus()); } }} aria-label="Ubah tag kategori" aria-pressed={tagTerbuka} title={tagTerbuka ? "Kunci tag kategori" : "Ubah tag kategori"} className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg border-0 bg-transparent text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]">{tagTerbuka ? <span aria-hidden="true">✓</span> : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>}</button></div></div>
                  <div className="flex flex-col gap-1.5 sm:col-span-2"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tipe Sewa</label><div id="tipe" className="grid grid-cols-2 rounded-[10px] bg-[var(--bg-subtle)] p-[3px]">
                    {[{ value: "fleksibel", label: "Fleksibel" }, { value: "harian", label: "Harian" }].map((opsi) => <button key={opsi.value} type="button" onClick={() => setEditForm((f) => ({ ...f, tipeSewa: opsi.value }))} aria-pressed={editForm.tipeSewa === opsi.value} className={`h-[36px] rounded-lg border-0 text-[13px] font-medium transition ${editForm.tipeSewa === opsi.value ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm" : "bg-transparent text-[var(--text-secondary)]"}`}>{opsi.label}</button>)}
                  </div></div>
                  <div className="grid grid-cols-1 gap-[18px] sm:col-span-2 sm:grid-cols-2">
                    {editForm.tipeSewa !== "harian" && <><div className="flex flex-col gap-1.5"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tarif 6 Jam</label><input type="text" inputMode="numeric" autoComplete="off" value={editForm.h6} onChange={(e) => setEditForm({ ...editForm, h6: e.target.value.replace(/\D/g, "") })} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" /></div><div className="flex flex-col gap-1.5"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tarif 12 Jam</label><input type="text" inputMode="numeric" autoComplete="off" value={editForm.h12} onChange={(e) => setEditForm({ ...editForm, h12: e.target.value.replace(/\D/g, "") })} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" /></div></>}
                    <div className="flex flex-col gap-1.5"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tarif 24 Jam</label><input type="text" inputMode="numeric" autoComplete="off" value={editForm.h24} required onChange={(e) => setEditForm({ ...editForm, h24: e.target.value.replace(/\D/g, "") })} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" /></div>
                    <div className="flex flex-col gap-1.5"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Denda per jam</label><input type="text" inputMode="numeric" autoComplete="off" value={editForm.denda} required onChange={(e) => setEditForm({ ...editForm, denda: e.target.value.replace(/\D/g, "") })} className="h-[42px] w-full rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" /></div>
                  </div>
                </div>
                {editItem.jenis === "satuan" && <div className="flex flex-col gap-1.5"><label className="text-[12.5px] font-medium text-[var(--text-secondary)]">Tambah nomor seri</label><textarea value={editForm.snBaru} onChange={(e) => setEditForm({ ...editForm, snBaru: e.target.value })} rows={3} className="min-h-[72px] w-full resize-y rounded-[10px] border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20" placeholder="S/N Tambahan..." /></div>}
                {editItem.jenis === "bundling" && (
                  <div className="rounded-lg border-2 border-solid border-[#F89774] bg-[#F89774]/10 p-4">
                    <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-[#F89774]">
                      Komponen Paket
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex-1 min-w-0">
                        <SearchableSelect
                          options={inv
                            .filter((i) => i.jenis === "satuan")
                            .map((i) => ({
                              value: String(i.id),
                              label: i.nama,
                              tag: i.tag,
                            }))}
                          value={editKompPilih}
                          onChange={setEditKompPilih}
                          placeholder="-- Pilih komponen --"
                        />
                      </div>
                      <input
                        type="number"
                        min="1"
                        value={editKompQty}
                        onChange={(e) => setEditKompQty(e.target.value)}
                        className="rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#7181E0] focus:ring-2 focus:ring-[#7181E0]/20"
                        style={{ width: 80 }}
                      />
                      <button
                        type="button"
                        onClick={tambahKomponenEdit}
                        className="rounded-lg border-0 bg-[#F89774] hover:bg-[#e67d5a] px-4 py-2 text-sm font-semibold text-white transition-colors"
                      >
                        Tambah
                      </button>
                    </div>
                    <ul className="flex flex-col gap-1 rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-2 text-sm">
                      {editKomponen.length === 0 && (
                        <li className="text-[var(--text-muted)] italic">
                          Belum ada alat.
                        </li>
                      )}
                      {editKomponen.map((k, idx) => (
                        <li
                          key={idx}
                          className="flex items-center justify-between gap-3 rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] px-2 py-1"
                        >
                          <span className="truncate">{k.nama}</span>
                          <span className="flex items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              value={k.qty}
                              onChange={(e) =>
                                setEditKomponen((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? { ...x, qty: e.target.value }
                                      : x,
                                  ),
                                )
                              }
                              className="rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 text-sm text-[var(--text-primary)] outline-none focus:border-[#7181E0]"
                              style={{ width: 64 }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditKomponen((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-red-600 font-bold"
                              aria-label="Hapus komponen"
                            >
                              ✕
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-[var(--text-muted)] mt-2 mb-0">
                      Perubahan isi paket hanya berlaku untuk booking baru.
                      Booking lama menyimpan salinan isinya sendiri.
                    </p>
                  </div>
                )}
                <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-[var(--border-color)] pt-4 sm:flex-row sm:items-center">
                  <button type="button" onClick={() => { const idAsli = editId; tutupEdit(); hapusBarang(idAsli); }} className="rounded-lg border-0 bg-transparent px-1 py-2 text-left text-sm font-medium text-[#F04438] transition hover:bg-[#F04438]/10" >Hapus Produk</button>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={tutupEdit} className="rounded-lg border border-solid border-[var(--border-color)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)]">Batal</button>
                    <button type="submit" className="rounded-lg border-0 bg-[#7181E0] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90">Simpan</button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
