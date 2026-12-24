"use client";

import InputHP from "@/components/ui/InputHP";
import { TANPA_JAMINAN, toggleJaminan } from "@/features/booking/lib/jaminan";
import { hpNormal } from "@/lib/penyewa";

export default function EditTabPenyewa({
  editForm,
  setEditForm,
  daftarMember,
  daftarJaminan,
}) {
  return (
    <div className="ui-edit-booking__pane">
      <div className="ui-edit-booking__grid">
        <div className="ui-edit-booking__f">
          <label className="ui-edit-booking__l" htmlFor="edit_penyewa_nama">
            Nama
          </label>
          <input
            id="edit_penyewa_nama"
            className="ui-edit-booking__in"
            value={editForm.penyewa}
            onChange={(e) => setEditForm({ ...editForm, penyewa: e.target.value })}
          />
        </div>
        <div className="ui-edit-booking__f">
          <label className="ui-edit-booking__l">No. HP</label>
          <InputHP
            name="hp_penyewa"
            ariaLabel="No. HP penyewa"
            value={editForm.hp_penyewa || ""}
            onChange={(hp_penyewa) => setEditForm({ ...editForm, hp_penyewa })}
            daftarPembanding={daftarMember}
            onPilihDuplikat={(orang) =>
              setEditForm({
                ...editForm,
                penyewa: orang.nama,
                hp_penyewa: hpNormal(orang.hp),
                alamat_penyewa: orang.alamat || editForm.alamat_penyewa,
              })
            }
          />
        </div>
        <div className="ui-edit-booking__f ui-edit-booking__full">
          <label className="ui-edit-booking__l" htmlFor="edit_penyewa_alamat">
            Alamat
          </label>
          <textarea
            id="edit_penyewa_alamat"
            rows={2}
            className="ui-edit-booking__ta"
            value={editForm.alamat_penyewa}
            onChange={(e) => setEditForm({ ...editForm, alamat_penyewa: e.target.value })}
          />
        </div>
        <div className="ui-edit-booking__f ui-edit-booking__full">
          <span className="ui-edit-booking__l">Jaminan</span>
          <div className="ui-edit-booking__chips">
            {daftarJaminan.map((jaminan) => {
              const arr = editForm.jaminan_sewa || [];
              const aktif = arr.includes(jaminan);
              const nonaktif =
                jaminan !== TANPA_JAMINAN && arr.includes(TANPA_JAMINAN);
              return (
                <button
                  key={jaminan}
                  type="button"
                  aria-pressed={aktif}
                  disabled={nonaktif}
                  onClick={() =>
                    setEditForm({
                      ...editForm,
                      jaminan_sewa: toggleJaminan(arr, jaminan),
                    })
                  }
                  className="ui-edit-booking__chip disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {jaminan}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
