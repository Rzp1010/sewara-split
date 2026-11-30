"use client";

import { TANPA_JAMINAN } from "@/lib/booking/helpers";

/**
 * Pemilih jaminan (tombol). Markup/class sama seperti versi inline sebelumnya;
 * aturan eksklusif "Tanpa Jaminan" tetap dari `toggleJaminan` (pemanggil).
 */
export default function PanelJaminan({ daftar = [], terpilih = [], onToggle }) {
  return (
    <div>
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
              className={`inline-flex h-8 items-center justify-center rounded-[7px] border px-3 text-[12.5px] transition-colors ${aktif ? "border-[#4f6fe0] bg-[#e8edfb] font-semibold text-[#4f6fe0]" : "border-[#eceef1] bg-white text-[#6b7280] hover:border-[#c7d2fe] hover:text-[#111827]"} ${nonaktif ? "cursor-not-allowed opacity-40" : ""}`}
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
