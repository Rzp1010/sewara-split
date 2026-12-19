"use client";

import { getSetting } from "@/lib/settings";
import {
  filterTime as filterTimeMurni,
  lewatJamTutup as lewatJamTutupMurni,
} from "@/features/booking/lib/jam";

// Ikat setting jam operasional (localStorage, sync) ke helper murni.
// Dibaca per render supaya perubahan setting langsung terpakai.
export function useJamOperasional() {
  const cfg = {
    mode: getSetting("jam_mode", "buka_tutup"),
    buka: parseInt(getSetting("jam_buka", "6"), 10) || 6,
    tutup: parseInt(getSetting("jam_tutup", "22"), 10) || 22,
  };
  return {
    filterTime: (time) => filterTimeMurni(time, cfg),
    lewatJamTutup: (date) => lewatJamTutupMurni(date, cfg),
  };
}