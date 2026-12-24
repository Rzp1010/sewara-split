"use client";

import InputHP from "@/components/ui/InputHP";
import PanelJaminan from "@/features/booking/components/PanelJaminan";
import { toggleJaminan } from "@/features/booking/lib/jaminan";
import { terBlacklist } from "@/lib/penyewa";
import { getFITUR } from "@/lib/features";

export default function BagianIdentitas({
  mode,
  blacklistHit,
  blacklistArr,
  namaPenyewa,
  gantiNamaPenyewa,
  hp_penyewa,
  gantiHpPenyewa,
  alamat_penyewa,
  setAlamatPenyewa,
  showSaran,
  setShowSaran,
  saranMember,
  pilihMemberSaran,
  memberDipilih,
  setMemberDipilih,
  setPilihSatu,
  daftarJaminan,
  jaminanTerpilih,
  setJaminanTerpilih,
}) {
  return (
    <>
      {blacklistHit && (
        <div className="ui-booking-alert ui-booking-alert--danger">
          <svg
            className="mt-0.5 h-5 w-5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <line x1="9" y1="9" x2="15" y2="15" />
            <line x1="15" y1="9" x2="9" y2="15" />
          </svg>
          <span>
            <strong>Penyewa ter-blacklist.</strong>{" "}
            {blacklistHit.alasan
              ? `Alasan: ${blacklistHit.alasan}.`
              : "Penyewa ini pernah bermasalah."}{" "}
            Booking tetap bisa dilanjutkan, hati-hati.
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="ui-booking-label">
            Penyewa
          </label>
          <div className="relative">
            <input
              id="nama_penyewa"
              className="ui-control"
              value={namaPenyewa}
              onChange={(e) => gantiNamaPenyewa(e.target.value)}
              onBlur={() => setTimeout(() => setShowSaran(false), 150)}
              autoComplete="off"
              placeholder="Ketik nama..."
            />
            {getFITUR().memberPromo &&
              showSaran &&
              saranMember.length > 0 && (
                <div className="ui-booking-popover">
                  {saranMember.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pilihMemberSaran(m)}
                      className="ui-booking-list-option"
                    >
                      <span className="flex min-w-0 flex-col items-start gap-0.5">
                        <span className="font-bold">{m.nama}</span>
                        <span className="flex flex-wrap gap-1">
                          {m.sumber === "member" && (
                            <span className="ui-booking-badge ui-booking-badge--success">
                              Member
                            </span>
                          )}
                          {terBlacklist(blacklistArr, { nama: m.nama, hp: m.hp }) && (
                            <span className="ui-booking-badge ui-booking-badge--danger">
                              Blacklist
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {m.hp || "-"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
          </div>
          {getFITUR().memberPromo && memberDipilih && (
            <div className="flex items-center gap-2 mt-2">
              <span
                className={`ui-booking-badge ${memberDipilih.sumber === "history" ? "ui-booking-badge--info" : "ui-booking-badge--success"}`}
              >
                {memberDipilih.sumber === "member" && "Member: "}
                {memberDipilih.nama}
                {Number(memberDipilih.diskon_persen) > 0
                  ? ` • ${memberDipilih.diskon_persen}%`
                  : ""}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMemberDipilih(null);
                  setPilihSatu(null);
                }}
                className="ui-button ui-button--icon ui-button--control ui-button--ghost shrink-0"
              >
                ✕
              </button>
            </div>
          )}
        </div>
        <div>
          <label className="ui-booking-label">
            No. HP
          </label>
          <InputHP
            name="hp_penyewa"
            ariaLabel="No. HP penyewa"
            value={hp_penyewa}
            onChange={gantiHpPenyewa}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4">
        <PanelJaminan
          scope={mode === "page" ? "booking" : "shared"}
          daftar={daftarJaminan}
          terpilih={jaminanTerpilih}
          onToggle={(o) => setJaminanTerpilih((p) => toggleJaminan(p, o))}
        />
        <div className="md:col-span-2">
          <label className="ui-booking-label">
            Alamat
          </label>
          <textarea
            id="alamat_penyewa"
            rows={2}
            value={alamat_penyewa}
            onChange={(e) => setAlamatPenyewa(e.target.value)}
            className="ui-control min-h-[60px] h-auto resize-y py-2.5 text-left"
          />
        </div>
      </div>
    </>
  );
}
