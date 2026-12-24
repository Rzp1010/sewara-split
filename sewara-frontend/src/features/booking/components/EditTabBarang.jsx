"use client";

import SearchableSelect from "@/components/SearchableSelect";

export default function EditTabBarang({
  editItems,
  ubahQtyEdit,
  kunciSNEdit,
  hapusEditItem,
  editPrintilanTerpilih,
  setEditPrintilanTerpilih,
  editPrintilanCustom,
  setEditPrintilanCustom,
  printilanDaftar,
  tambahTerbuka,
  setTambahTerbuka,
  opsiEdit,
  editSelectedId,
  setEditSelectedId,
  isiSnEdit,
  tambahEditItem,
}) {
  return (
    <div className="ui-edit-booking__pane">
      <table className="ui-edit-booking__tbl">
        <thead>
          <tr>
            <th>Nama</th>
            <th style={{ width: 64 }}>Qty</th>
            <th>S/N</th>
            <th className="ui-edit-booking__r" style={{ width: 56 }}></th>
          </tr>
        </thead>
        <tbody>
          {editItems.length === 0 && (
            <tr>
              <td colSpan={4} className="ui-edit-booking__sn">
                Belum ada barang.
              </td>
            </tr>
          )}
          {editItems.map((item, idx) => (
            <tr key={idx}>
              <td>{item.ref?.nama ?? "barang tidak ditemukan"}</td>
              <td>
                <input
                  className="ui-edit-booking__qty"
                  inputMode="numeric"
                  value={item.qty}
                  onChange={(e) => ubahQtyEdit(idx, e.target.value.replace(/\D/g, ""))}
                  aria-label={`Jumlah ${item.ref?.nama ?? "barang tidak ditemukan"}`}
                />
              </td>
              <td className="ui-edit-booking__sn">
                {item.ref.jenis === "satuan" ? (
                  <button
                    type="button"
                    onClick={() => kunciSNEdit()}
                    className="ui-edit-booking__sn-btn"
                    title="Klik untuk memilih S/N"
                  >
                    {item.sn || "Pilih S/N"}
                  </button>
                ) : (item.assignedSNs || []).length === 0 ? (
                  <span>Paket Bundling</span>
                ) : (
                  (item.assignedSNs || []).map((a, ai) => (
                    <div key={ai}>
                      <span className="font-semibold">{a.nama}:</span>{" "}
                      {(a.sns || []).join(", ")}
                    </div>
                  ))
                )}
              </td>
              <td className="ui-edit-booking__r">
                <button
                  type="button"
                  onClick={() => hapusEditItem(idx)}
                  className="ui-edit-booking__del"
                >
                  Hapus
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {printilanDaftar.length > 0 && (
        <div className="ui-edit-booking__f" style={{ marginTop: 14 }}>
          <span className="ui-edit-booking__l">Aksesoris</span>
          <div className="ui-edit-booking__checks">
            {printilanDaftar.map((item) => (
              <label key={item} className="ui-edit-booking__check">
                <input
                  type="checkbox"
                  checked={editPrintilanTerpilih.includes(item)}
                  onChange={(e) =>
                    setEditPrintilanTerpilih(
                      e.target.checked
                        ? [...editPrintilanTerpilih, item]
                        : editPrintilanTerpilih.filter((x) => x !== item),
                    )
                  }
                />
                {item}
              </label>
            ))}
          </div>
          <input
            type="text"
            className="ui-edit-booking__in"
            style={{ marginTop: 8 }}
            value={editPrintilanCustom}
            onChange={(e) => setEditPrintilanCustom(e.target.value)}
            placeholder="Aksesoris lain (pisahkan dengan koma)..."
          />
        </div>
      )}

      <button
        type="button"
        aria-expanded={tambahTerbuka}
        onClick={() => setTambahTerbuka((v) => !v)}
        className="ui-edit-booking__add-t"
      >
        <span aria-hidden="true" className="ui-edit-booking__add-caret">
          &#9654;
        </span>
        Tambah barang
      </button>
      {tambahTerbuka && (
        <div className="ui-edit-booking__add-b">
          <SearchableSelect
            options={opsiEdit}
            value={editSelectedId}
            onChange={async (v) => {
              setEditSelectedId(v);
              if (v) {
                await isiSnEdit(v);
                const qtyInp = document.getElementById("edit_qty_input");
                if (qtyInp) {
                  qtyInp.style.display = "";
                  qtyInp.value = 1;
                }
              }
            }}
            placeholder="Pilih barang dari katalog"
          />
          <div className="ui-edit-booking__add-r">
            <input
              id="edit_qty_input"
              type="text"
              inputMode="numeric"
              defaultValue={1}
              placeholder="Qty"
              className="ui-edit-booking__in"
              onChange={(e) => {
                e.target.value = e.target.value.replace(/\D/g, "");
              }}
            />
            <button
              type="button"
              onClick={tambahEditItem}
              className="ui-button ui-button--primary"
            >
              Tambahkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
