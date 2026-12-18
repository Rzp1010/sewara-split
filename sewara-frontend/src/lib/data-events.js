// Event lintas halaman: `dataChanged` memicu refresh, `dataError` memicu toast.
// Dipakai modul data mana pun (db.js lama maupun features/*/api.js).

export function kirimEventData() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dataChanged"));
  }
}

export function laporError(detail) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dataError", { detail }));
  }
}