"use client";

import { TANPA_JAMINAN } from "@/lib/booking/helpers";

/**
 * Pemilih jaminan dengan chip UI v2. Aturan eksklusif "Tanpa Jaminan"
 * tetap dari `toggleJaminan` (pemanggil).
 */
export default function PanelJaminan({ daftar = [], terpilih = [], onToggle }) {
  return (
    <div className="ui-v2">
      <label className="mb-2 block text-[12.5px] font-bold tracking-[0.02em] text-[var(--text-primary)]">
        Jaminan
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {daftar.map((o) => {
          const aktif = terpilih.includes(o);
          const nonaktif =
            o !== TANPA_JAMINAN && terpilih.includes(TANPA_JAMINAN);
          return (
            <button
              key={o}
              type="button"
              disabled={nonaktif}
              onClick={() => onToggle(o)}
              aria-pressed={aktif}
              className={`ui-chip ${nonaktif ? "cursor-not-allowed opacity-40" : ""}`}
            >
              {aktif ? "✓ " : ""}
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}
