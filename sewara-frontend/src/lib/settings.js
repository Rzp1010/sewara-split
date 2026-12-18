/**
 * Setting aplikasi: cache lokal (localStorage, sinkron) + sumber tenant di backend.
 *
 * getSetting()/setSetting() SENGAJA sinkron karena dipakai saat render.
 * Sumber kebenarannya tetap backend: initSettings() menarik semua setting
 * tenant ke localStorage saat mount.
 */

import { api } from "@/lib/api-client";
import { kirimEventData } from "@/lib/data-events";

function bacaLocalSettings() {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem("rentalpro_settings") || "{}");
  } catch {
    return {};
  }
}

/** Baca setting lokal (sinkron, untuk render). */
export function getSetting(key, fallback) {
  return bacaLocalSettings()[key] ?? fallback;
}

/** Tulis setting lokal + dorong ke backend (fire-and-forget). */
export function setSetting(key, value) {
  if (typeof localStorage !== "undefined") {
    const settings = bacaLocalSettings();
    settings[key] = value;
    localStorage.setItem("rentalpro_settings", JSON.stringify(settings));
  }
  api.settings
    .upsert({ key, value: JSON.stringify(value) })
    .catch((e) => console.error("setSetting sync error:", e.message));
  kirimEventData();
}

/** Baca setting tenant dari backend (async). */
export async function getSettingTenant(key, fallback) {
  try {
    const { setting } = await api.settings.get(key);
    if (!setting?.value) return fallback;
    try {
      return JSON.parse(setting.value);
    } catch {
      return fallback;
    }
  } catch (e) {
    console.error("getSettingTenant error:", e.message);
    return fallback;
  }
}

/** Tulis setting tenant ke backend. */
export async function setSettingTenant(key, value) {
  try {
    await api.settings.upsert({ key, value: JSON.stringify(value) });
    kirimEventData();
    return { ok: true };
  } catch (e) {
    console.error("setSettingTenant error:", e.message);
    return { ok: false, error: e.message };
  }
}

/** Menit auto-logout tenant. */
export async function getAutoLogoutMenit() {
  const nilai = await getSettingTenant("auto_logout_minutes", 15);
  return parseInt(nilai, 10) || 15;
}

/**
 * Sinkron setting tenant → localStorage saat mount.
 *
 * Ini yang mengisi cache lokal, sehingga getSetting() (sinkron) di seluruh
 * halaman membaca nilai tenant yang benar — bukan default.
 */
export async function initSettings() {
  if (typeof localStorage === "undefined") return;
  try {
    const { settings } = await api.settings.getAll();
    const data = settings || [];
    const sebelum = bacaLocalSettings();

    if (data.length > 0) {
      const merged = { ...sebelum };
      for (const row of data) {
        try {
          merged[row.key] = JSON.parse(row.value);
        } catch {
          merged[row.key] = row.value;
        }
      }
      const berubah = JSON.stringify(merged) !== JSON.stringify(sebelum);
      localStorage.setItem("rentalpro_settings", JSON.stringify(merged));
      if (berubah && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("settingChanged"));
      }
    } else {
      // Tenant belum punya setting → tanam nilai lokal ke backend.
      const rows = Object.entries(sebelum).map(([key, value]) => ({
        key,
        value: JSON.stringify(value),
      }));
      if (rows.length > 0) await api.settings.upsert(rows);
    }
  } catch (e) {
    console.error("initSettings error:", e.message);
  }
}