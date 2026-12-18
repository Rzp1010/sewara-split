"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSetting } from "@/lib/settings";

// Geser board horizontal: mode dari setting, posisi panah kiri/kanan, dan
// pengukuran ulang tiap filter berubah (lebar konten ikut berubah).
export function useBoardScroll({
  refresh,
  cariQ,
  rentangKunci,
  kustomMulai,
  kustomAkhir,
  sembunyikanRiwayat,
}) {
  const boardMode = getSetting("board_mode", "scroll");
  const boardRef = useRef(null);
  const [boardScrollState, setBoardScrollState] = useState({
    left: true,
    right: false,
  });

  const updateBoardScrollState = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const maxScroll = board.scrollWidth - board.clientWidth;
    setBoardScrollState((prev) => {
      const next = {
        left: board.scrollLeft <= 1,
        right: maxScroll <= 1 || board.scrollLeft >= maxScroll - 1,
      };
      return prev.left === next.left && prev.right === next.right ? prev : next;
    });
  }, []);

  const scrollBoard = (amount) => {
    boardRef.current?.scrollBy({ left: amount, behavior: "smooth" });
  };

  useEffect(() => {
    if (boardMode !== "scroll") return;
    const board = boardRef.current;
    if (!board) return;
    updateBoardScrollState();
    board.addEventListener("scroll", updateBoardScrollState, { passive: true });
    window.addEventListener("resize", updateBoardScrollState);
    return () => {
      board.removeEventListener("scroll", updateBoardScrollState);
      window.removeEventListener("resize", updateBoardScrollState);
    };
  }, [
    boardMode,
    updateBoardScrollState,
    refresh,
    cariQ,
    rentangKunci,
    kustomMulai,
    kustomAkhir,
    sembunyikanRiwayat,
  ]);

  return { boardMode, boardRef, boardScrollState, scrollBoard };
}