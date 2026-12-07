"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui";
import { useNotify } from "@/components/NotificationProvider";
import ErrorMuat from "@/components/ErrorMuat";

const INPUT =
  "w-full rounded-lg border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500";

/** Halaman kelola changelog aplikasi (khusus superadmin). */
export default function ChangelogPage() {
  const router = useRouter();
  const { notify, confirm: konfirm } = useNotify();
  const [items, setItems] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [ulang, setUlang] = useState(0);

  useEffect(() => {
    let batal = false;
    (async () => {
      try {
        const data = await api.changelog.admin();
        if (batal) return;
        setItems(data?.items || []);
        setError(false);
      } catch (e) {
        if (batal) return;
        if (e?.status === 401 || e?.status === 403) {
          router.replace("/dashboard");
          return;
        }
        setError(true);
      } finally {
        if (!batal) setMemuat(false);
      }
    })();
    return () => {
      batal = true;
    };
  }, [router, ulang]);

  const ubah = (i, field, val) =>
    setItems((prev) =>
      prev.map((it, idx) => (idx === i ? { ...it, [field]: val } : it)),
    );

  const tambah = () =>
    setItems((prev) => [
      ...prev,
      {
        id: `baru-${Date.now()}`,
        judul: "",
        detail: "",
        cara_pakai: "",
        tampil: false,
        urutan: prev.length,
      },
    ]);

  const hapus = async (i) => {
    const ok = await konfirm("Hapus pembaruan ini?");
    if (ok) setItems((prev) => prev.filter((_, idx) => idx !== i));
  };

  const geser = (i, arah) =>
    setItems((prev) => {
      const j = i + arah;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next.map((it, idx) => ({ ...it, urutan: idx }));
    });

  const simpan = async () => {
    if (items.some((it) => !it.judul.trim())) {
      return notify("Judul pembaruan wajib diisi.", "error");
    }
    setMenyimpan(true);
    try {
      const data = await api.changelog.simpan(
        items.map((it, idx) => ({
          judul: it.judul.trim(),
          detail: it.detail || "",
          cara_pakai: it.cara_pakai || "",
          tampil: !!it.tampil,
          urutan: idx,
        })),
      );
      setItems(data?.items || []);
      notify("Pembaruan disimpan.");
    } catch (e) {
      notify("Gagal menyimpan: " + (e?.message || "kesalahan server"), "error");
    } finally {
      setMenyimpan(false);
    }
  };

  const jumlahTayang = items.filter((it) => it.tampil).length;

  return (
    <div className="pb-24">
      <h2 className="mb-1 text-2xl font-bold tracking-tight">Apa yang Baru</h2>
      <p className="mb-6 text-sm text-[var(--text-secondary)]">
        Kelola pembaruan yang tampil di modal &quot;Ada yang baru nih di
        Sewara&quot;. Centang <b>Tayangkan</b> untuk menampilkannya ke semua
        pengguna; biarkan tidak dicentang sebagai draf.
      </p>

      <div className="mb-6 rounded-xl border border-solid border-[var(--border-color)] bg-[var(--bg-subtle)] p-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
        Menyimpan perubahan pada item yang <b>tayang</b> membuat modal muncul
        lagi sekali untuk setiap pengguna (kontrol &quot;Jangan tampilkan
        lagi&quot; mereka ter-reset). Item draf tidak memicu apa pun. Saat ini{" "}
        <b>{jumlahTayang}</b> pembaruan tayang.
      </div>

      {error ? (
        <ErrorMuat
          onRetry={() => {
            setMemuat(true);
            setError(false);
            setUlang((n) => n + 1);
          }}
        />
      ) : memuat ? (
        <p role="status" className="py-12 text-center text-sm text-[var(--text-muted)]">
          Memuat pembaruan...
        </p>
      ) : (
        <div className="space-y-4">
          {items.length === 0 && (
            <p className="rounded-xl border border-dashed border-solid border-[var(--border-color)] py-10 text-center text-sm text-[var(--text-muted)]">
              Belum ada pembaruan. Klik &quot;Tambah pembaruan&quot; untuk mulai.
            </p>
          )}
          {items.map((it, i) => (
            <div
              key={it.id || i}
              className="rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-surface)] p-4 shadow-sm"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-secondary)]">
                  {i + 1}
                </span>
                <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={!!it.tampil}
                    onChange={(e) => ubah(i, "tampil", e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-[var(--text-primary)]"
                  />
                  Tayangkan
                </label>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => geser(i, -1)}
                    disabled={i === 0}
                    aria-label="Naikkan"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => geser(i, 1)}
                    disabled={i === items.length - 1}
                    aria-label="Turunkan"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => hapus(i)}
                    aria-label="Hapus"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-solid border-[var(--border-color)] bg-[var(--bg-surface)] text-red-600 hover:bg-red-50"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Nama update
              </label>
              <input
                className={INPUT}
                value={it.judul}
                onChange={(e) => ubah(i, "judul", e.target.value)}
                placeholder="Mis. Terapkan Booking saat transaksi sudah aktif"
              />

              <label className="mb-1 mt-3 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Cara pakai
              </label>
              <textarea
                className={INPUT}
                rows={2}
                value={it.cara_pakai}
                onChange={(e) => ubah(i, "cara_pakai", e.target.value)}
                placeholder="Langkah singkat memakai fitur ini"
              />

              <label className="mb-1 mt-3 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Detail yang berubah
              </label>
              <textarea
                className={INPUT}
                rows={2}
                value={it.detail}
                onChange={(e) => ubah(i, "detail", e.target.value)}
                placeholder="Apa saja yang berubah"
              />
            </div>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-solid border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3 md:pl-20">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Button
            variant="outline"
            onClick={tambah}
            className="rounded-lg px-4 py-2 text-sm font-semibold"
          >
            + Tambah pembaruan
          </Button>
          <Button
            onClick={simpan}
            loading={menyimpan}
            disabled={menyimpan || memuat}
            className="rounded-lg px-5 py-2 text-sm font-semibold"
          >
            Simpan
          </Button>
        </div>
      </div>
    </div>
  );
}
