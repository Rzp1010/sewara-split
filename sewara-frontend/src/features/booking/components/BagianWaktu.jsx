"use client";

import DateTimePicker from "@/components/DateTimePicker";
import { getSetting } from "@/lib/settings";

export default function BagianWaktu({
  ambilWaktu,
  gantiAmbil,
  filterTime,
  durasiCepat,
  isiDurasi,
  selectedDurasi,
  pilihCustom,
  showCustom,
  kembaliWaktu,
  gantiKembali,
  lewatJamTutup,
}) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="ui-booking-label">
            Waktu Ambil
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <DateTimePicker
                value={ambilWaktu}
                onChange={gantiAmbil}
                minDate={new Date()}
                filterTime={filterTime}
                showTime
                placeholder="Pilih tgl & jam ambil"
                inputClassName="ui-control"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const m = now.getMinutes();
                // snap 30 menit: 00-14 -> :00, 15-44 -> :30, 45-59 -> jam berikutnya
                const rounded = Math.round(m / 30) * 30;
                now.setMinutes(rounded, 0, 0);
                if (
                  getSetting("jam_mode", "buka_tutup") === "buka_tutup"
                ) {
                  const buka =
                    parseInt(getSetting("jam_buka", "6"), 10) || 6;
                  const tutup =
                    parseInt(getSetting("jam_tutup", "22"), 10) || 22;
                  if (now.getHours() < buka) now.setHours(buka, 0, 0, 0);
                  if (now.getHours() > tutup)
                    now.setHours(tutup, 0, 0, 0);
                }
                gantiAmbil(now);
              }}
              className="ui-button ui-button--control ui-button--secondary shrink-0"
            >
              Sekarang
            </button>
          </div>
        </div>
        <div>
          <label className="ui-booking-label">
            Durasi Sewa
          </label>
          <div className="flex flex-wrap gap-2">
            {durasiCepat.map((d) => (
              <button
                key={d.jam}
                type="button"
                onClick={() => isiDurasi(d.jam)}
                aria-pressed={selectedDurasi === d.jam}
                className="ui-chip"
              >
                {d.label}
              </button>
            ))}
            <button
              type="button"
              onClick={pilihCustom}
              aria-pressed={showCustom}
              className="ui-chip"
            >
              Custom
            </button>
          </div>
        </div>
      </div>
      {showCustom && (
        <div className="grid grid-cols-1 sm:grid-cols-2 mt-4">
          <div className="col-span-full">
            <label className="ui-booking-label">
              Waktu Kembali (Manual)
            </label>
            <DateTimePicker
              value={kembaliWaktu}
              onChange={gantiKembali}
              minDate={ambilWaktu || new Date()}
              showTime
              placeholder="Pilih tgl & jam kembali"
              inputClassName="ui-control"
            />
          </div>
        </div>
      )}
      {kembaliWaktu && lewatJamTutup(kembaliWaktu) && (
        <div className="ui-booking-alert ui-booking-alert--warning mt-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clipRule="evenodd"
            />
          </svg>
          <span>
            Waktu kembali melewati jam operasional (tutup{" "}
            {parseInt(getSetting("jam_tutup", "22"), 10) || 22}.00).
            Booking tetap bisa disimpan.
          </span>
        </div>
      )}
    </>
  );
}
