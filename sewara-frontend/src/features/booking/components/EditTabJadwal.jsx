"use client";

import DateTimePicker from "@/components/DateTimePicker";

export default function EditTabJadwal({
  editForm,
  ubahEditWaktu,
  filterTime,
  jamKembali,
  geserWaktuKembali,
}) {
  return (
    <div className="ui-edit-booking__pane">
      <div className="ui-edit-booking__grid">
        <div className="ui-edit-booking__f">
          <span className="ui-edit-booking__l">Waktu ambil</span>
          <DateTimePicker
            value={editForm.waktu_ambil_rencana}
            onChange={(v) => ubahEditWaktu({ waktu_ambil_rencana: v })}
            minDate={new Date()}
            filterTime={filterTime}
            showTime
            placeholder="Pilih tgl & jam"
          />
        </div>
        <div className="ui-edit-booking__f">
          <span className="ui-edit-booking__l">Waktu kembali</span>
          <DateTimePicker
            value={editForm.waktu_kembali_rencana}
            onChange={(v) => ubahEditWaktu({ waktu_kembali_rencana: v })}
            minDate={editForm.waktu_ambil_rencana || new Date()}
            showTime
            placeholder="Pilih tgl & jam"
          />
        </div>
      </div>
      <div className="ui-edit-booking__adj">
        <div className="ui-edit-booking__adj-h">
          <span className="ui-edit-booking__l">Ubah waktu kembali</span>
          <span className="ui-edit-booking__newtime">Kembali: {jamKembali}</span>
        </div>
        <div className="ui-edit-booking__quick">
          {[6, 12, 24].map((jam) => (
            <button
              key={jam}
              type="button"
              className="ui-edit-booking__qbtn"
              onClick={() => geserWaktuKembali(jam)}
            >
              +{jam} jam
            </button>
          ))}
          <span className="ui-edit-booking__qsep" />
          {[-6, -12].map((jam) => (
            <button
              key={jam}
              type="button"
              className="ui-edit-booking__qbtn ui-edit-booking__qbtn--minus"
              onClick={() => geserWaktuKembali(jam)}
            >
              −{Math.abs(jam)} jam
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
