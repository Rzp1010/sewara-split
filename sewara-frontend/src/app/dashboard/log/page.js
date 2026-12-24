"use client";

import { useState, useEffect, useCallback } from "react";
import { getLogsTerbaru } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { Button, EmptyState } from "@/components/ui";
import ErrorMuat from "@/components/ErrorMuat";

// Fallback utk log lama (sebelum kolom pelayan/trx_info ada): tebak dari catatan/detail lama
function trxInfoFallback(log) {
  const pyw = (log.catatan || "").match(/Oleh:\s*(.+)/)?.[1];
  const inv = (log.detail || "").match(/Invoice:\s*([A-Za-z0-9-]+)/)?.[1];
  const parts = [pyw, inv].filter(Boolean);
  return parts.length ? parts.join(" • ") : "-";
}

export default function LogPage() {
  const [logs, setLogs] = useState([]);
  const [offset, setOffset] = useState(0);
  const [habis, setHabis] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState(false);

  const muat = useCallback(async (dariOffset, ganti) => {
    setMemuat(true);
    setError(false);
    try {
      const l = await getLogsTerbaru(dariOffset);
      setLogs((prev) => (ganti ? l : [...prev, ...l]));
      setOffset(dariOffset + l.length);
      setHabis(l.length === 0);
    } catch {
      setError(true);
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    muat(0, true);
  }, [muat]);

  useEffect(() => {
    const handler = () => {
      (async () => {
        await muat(0, true);
      })();
    };
    window.addEventListener("dataChanged", handler);
    return () => window.removeEventListener("dataChanged", handler);
  }, [muat]);

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold tracking-tight">Log Aktivitas</h2>
      {error ? (
        <ErrorMuat onRetry={() => muat(0, true)} />
      ) : memuat && logs.length === 0 ? (
        <p role="status" className="py-12 text-center text-sm text-[var(--text-muted)]">Memuat log aktivitas...</p>
      ) : <div className="overflow-x-auto rounded-xl border-2 border-solid border-[var(--border-color)] bg-[var(--bg-surface)] shadow-lg">
        <table className="w-full min-w-[640px] border-collapse whitespace-nowrap text-sm">
          <thead className="bg-[var(--bg-subtle)] text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3 text-left">Waktu</th>
              <th className="px-4 py-3 text-left">Aktivitas</th>
              <th className="px-4 py-3 text-left">Dilayani Oleh</th>
              <th className="px-4 py-3 text-left">Penyewa</th>
              <th className="px-4 py-3 text-left">Catatan</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 && !memuat && (
              <tr>
                <td colSpan={5}>
                  <EmptyState message="Belum ada log aktivitas." />
                </td>
              </tr>
            )}
            {logs.map((log, idx) => (
              <tr key={`${log.id}-${idx}`} className="hover:bg-[var(--bg-subtle)]">
                <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                  {formatTanggal(log.waktu)}
                </td>
                <td
                  className={`px-4 py-3 font-medium ${(log.aktivitas || "").includes("Keluar") ? "text-blue-700" : (log.aktivitas || "").includes("Masuk") || (log.aktivitas || "").includes("Selesai") ? "text-emerald-700" : (log.aktivitas || "").includes("Dibatalkan") ? "text-red-700" : (log.aktivitas || "").includes("Pembayaran") ? "text-[#7181E0]" : "text-[var(--text-primary)]"}`}
                >
                  {log.aktivitas}
                </td>
                <td className="px-4 py-3 text-xs">{log.pelayan || "-"}</td>
                <td className="px-4 py-3 text-xs">
                  {log.trx_info || trxInfoFallback(log)}
                </td>
                <td className="px-4 py-3 text-xs text-red-700">
                  {log.catatan || "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      {!error && <div className="flex items-center justify-center mt-4">
        <Button
          variant="ghost"
          onClick={() => {
            (async () => {
              setMemuat(true);
              await muat(offset, false);
              setMemuat(false);
            })();
          }}
          disabled={habis || memuat}
          loading={memuat}
          className="rounded-lg border-0 bg-[var(--bg-subtle)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--border-color)]"
        >
          {habis ? "Semua log sudah dimuat" : "Muat Lagi"}
        </Button>
      </div>}
    </div>
  );
}
