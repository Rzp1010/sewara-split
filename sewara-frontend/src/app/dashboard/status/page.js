"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { getTransactionById } from "@/features/transactions/api";
import { getMe } from "@/features/auth/api";
import { useNotify } from "@/components/NotificationProvider";
import { useTransactionsAktif } from "@/hooks/useTransactions";
import ModalEditTransaksi from "@/features/booking/components/ModalEditTransaksi";
import FormBookingBaru from "@/features/booking/components/FormBookingBaru";
import { Modal } from "@/components/ui/Modal";
import ModalPerpanjang from "@/features/transactions/components/ModalPerpanjang";
import PilihSN from "@/components/PilihSN";
import { useStatusFilter } from "@/features/status/hooks/useStatusFilter";
import { useStatusAksi } from "@/features/status/hooks/useStatusAksi";
import { useChatBadge } from "@/features/status/hooks/useChatBadge";
import { useBoardScroll } from "@/features/status/hooks/useBoardScroll";
import BoardStatus from "@/features/status/components/BoardStatus";

const InvoiceView = dynamic(() => import("@/components/InvoiceView"), {
  ssr: false,
});
const ModalDetailTransaksi = dynamic(
  () => import("@/features/status/components/ModalDetailTransaksi"),
  { ssr: false },
);
const ModalBayarTransaksi = dynamic(
  () => import("@/features/status/components/ModalBayarTransaksi"),
  { ssr: false },
);
const ModalKondisiBarang = dynamic(
  () => import("@/features/status/components/ModalKondisiBarang"),
  { ssr: false },
);
const ModalLengkapiKurang = dynamic(
  () => import("@/features/status/components/ModalLengkapiKurang"),
  { ssr: false },
);
const ModalEditBayar = dynamic(
  () => import("@/features/status/components/ModalEditBayar"),
  { ssr: false },
);
const ChatPanelTransaksi = dynamic(
  () => import("@/features/status/components/ChatPanelTransaksi"),
  { ssr: false },
);

export default function StatusPage() {
  const { notify, confirm: konfirm, confirmChoice } = useNotify();
  const [refresh, setRefresh] = useState(0);
  const [bookingBaruOpen, setBookingBaruOpen] = useState(false);
  const { data: cachedTransactions, refetch: refetchTransactions } =
    useTransactionsAktif();
  const [detailTrx, setDetailTrx] = useState(null);
  const [editTrx, setEditTrx] = useState(null);
  const [cetakData, setCetakData] = useState(null);
  const [chatTrx, setChatTrx] = useState(null);
  const [editBayarIdx, setEditBayarIdx] = useState(null);
  const [userRole, setUserRole] = useState("");
  const [userId, setUserId] = useState("");

  const filter = useStatusFilter({
    refresh,
    cachedTransactions,
    refetchTransactions,
  });
  const {
    trx,
    loadingAktif,
    setLoadingAktif,
    rentangKunci,
    kustomMulai,
    kustomAkhir,
    cariQ,
    sembunyikanRiwayat,
  } = filter;
  const { chatBadge, nolkanBadge } = useChatBadge();
  const { boardMode, boardRef, boardScrollState, scrollBoard } = useBoardScroll(
    {
      refresh,
      cariQ,
      rentangKunci,
      kustomMulai,
      kustomAkhir,
      sembunyikanRiwayat,
    },
  );

  const aksi = useStatusAksi({
    setRefresh,
    notify,
    konfirm,
    confirmChoice,
    userRole,
    detailTrx,
    editBayarIdx,
    setEditBayarIdx,
  });

  useEffect(() => {
    const handler = () => setRefresh((r) => r + 1);
    window.addEventListener("settingChanged", handler);
    // dataChanged now handled by useTransactions hook
    return () => {
      window.removeEventListener("settingChanged", handler);
    };
  }, []);

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const user = await getMe();
        if (aktif && user) {
          setUserRole(user.role || "");
          setUserId(user.id || "");
        }
      } catch {}
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const bukaChat = (t) => setChatTrx(t);
  const onChatRead = nolkanBadge;

  const bukaDetail = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    setDetailTrx(lengkap || t);
    setEditBayarIdx(null);
  }, []);

  const bukaEdit = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    setEditTrx(lengkap || t);
  }, []);

  const bukaInvoice = useCallback(async (t) => {
    const lengkap = await getTransactionById(t.id);
    if (lengkap) setCetakData(lengkap);
  }, []);

  // Handler stabil untuk <KartuTrx> (memo): delegasi lewat ref supaya
  // identitas fungsi tidak berubah tiap render (memo tetap efektif).
  const aksiRef = useRef({});
  useEffect(() => {
    aksiRef.current = {
      prosesAmbil: aksi.prosesAmbil,
      prosesKembali: aksi.prosesKembali,
      prosesPerpanjang: aksi.prosesPerpanjang,
      prosesPaksaSelesai: aksi.prosesPaksaSelesai,
      bukaChat,
    };
  });
  const onAmbil = useCallback((id) => aksiRef.current.prosesAmbil(id), []);
  const onKembali = useCallback((id) => aksiRef.current.prosesKembali(id), []);
  const onPerpanjang = useCallback(
    (id) => aksiRef.current.prosesPerpanjang(id),
    [],
  );
  const onChat = useCallback((t) => aksiRef.current.bukaChat(t), []);
  const onPaksaSelesai = useCallback(
    (t) => aksiRef.current.prosesPaksaSelesai(t),
    [],
  );

  const bukaEditBayar = (bi) => {
    setEditBayarIdx(bi);
  };

  return (
    <>
      <div className="ui-v2 min-h-full bg-[var(--bg-body)]">
        {aksi.modalPerpanjang && <ModalPerpanjang data={aksi.modalPerpanjang} onClose={() => aksi.setModalPerpanjang(null)} onConfirm={(opsi) => aksi.modalPerpanjang.terapkan(opsi)} />}
        <Modal isOpen={bookingBaruOpen} onClose={() => setBookingBaruOpen(false)} title="Booking baru" size="3xl" closeOnOverlay={false} maxHeight="min(760px, 90dvh)" className="booking-create-modal" contentClassName="px-0 py-0">
          <FormBookingBaru mode="modal" daftarAktif={trx} notify={notify} confirmChoice={confirmChoice} onSukses={() => { setBookingBaruOpen(false); setRefresh((r) => r + 1); }} onTutup={() => setBookingBaruOpen(false)} />
        </Modal>
        <BoardStatus
          rentangKunci={rentangKunci}
          setRentangKunci={filter.setRentangKunci}
          kustomMulai={kustomMulai}
          setKustomMulai={filter.setKustomMulai}
          kustomAkhir={kustomAkhir}
          setKustomAkhir={filter.setKustomAkhir}
          cariQ={cariQ}
          setCariQ={filter.setCariQ}
          filterWaktuAmbil={filter.filterWaktuAmbil}
          setFilterWaktuAmbil={filter.setFilterWaktuAmbil}
          urutkan={filter.urutkan}
          setUrutkan={filter.setUrutkan}
          sembunyikanRiwayat={sembunyikanRiwayat}
          toggleSembunyikanRiwayat={filter.toggleSembunyikanRiwayat}
          columns={filter.columns}
          kolomSumber={filter.kolomSumber}
          boardMode={boardMode}
          boardRef={boardRef}
          boardScrollState={boardScrollState}
          scrollBoard={scrollBoard}
          chatBadge={chatBadge}
          onBookingBaru={() => setBookingBaruOpen(true)}
          onAmbil={onAmbil}
          onKembali={onKembali}
          onPerpanjang={onPerpanjang}
          onBayar={aksi.bukaBayar}
          onDetail={bukaDetail}
          onEdit={bukaEdit}
          onInvoice={bukaInvoice}
          onChat={onChat}
          onPaksaSelesai={onPaksaSelesai}
          siapPaksaSelesai={aksi.siapPaksaSelesai}
          onLengkapi={aksi.prosesLengkapi}
          notify={notify}
        />
      </div>

      {typeof document !== "undefined" && detailTrx && (
        <ModalDetailTransaksi
          trx={detailTrx}
          onClose={() => {
            setDetailTrx(null);
            setEditBayarIdx(null);
          }}
          userRole={userRole}
          onEditBayar={bukaEditBayar}
          onHapusBayar={aksi.hapusBayar}
          onAmbil={onAmbil}
          onKembali={onKembali}
          onBayar={aksi.bukaBayar}
          onPerpanjang={onPerpanjang}
          onEdit={bukaEdit}
          onInvoice={bukaInvoice}
          onPaksaSelesai={onPaksaSelesai}
          onLengkapi={aksi.prosesLengkapi}
          paksaSiap={aksi.siapPaksaSelesai(detailTrx)}
        />
      )}

      {typeof document !== "undefined" && aksi.bayarTrx && (
        <ModalBayarTransaksi
          trx={aksi.bayarTrx}
          onClose={() => aksi.setBayarTrx(null)}
          jumlah={aksi.bayarJumlah}
          setJumlah={aksi.setBayarJumlah}
          metode={aksi.bayarMetode}
          setMetode={aksi.setBayarMetode}
          catatan={aksi.bayarCatatan}
          setCatatan={aksi.setBayarCatatan}
          bukti={aksi.bayarBukti}
          setBukti={aksi.setBayarBukti}
          onSimpan={aksi.catatBayar}
        />
      )}

      {aksi.snModal && (
        <PilihSN
          subjudul="Pilih unit yang diserahkan ke penyewa."
          labelUtama="Serahkan"
          entries={aksi.snModal.entries}
          onBatal={() => {
            aksi.snModal.resolve(null);
            aksi.setSnModal(null);
          }}
          onSimpan={(entries) => {
            aksi.snModal.resolve(entries);
            aksi.setSnModal(null);
          }}
        />
      )}

      {typeof document !== "undefined" && aksi.kondisiModal && (
        <ModalKondisiBarang
          modal={aksi.kondisiModal}
          setModal={aksi.setKondisiModal}
          onSubmit={aksi.submitKondisiModal}
          userRole={userRole}
        />
      )}

      {typeof document !== "undefined" && aksi.lengkapiModal && (
        <ModalLengkapiKurang
          modal={aksi.lengkapiModal}
          setModal={aksi.setLengkapiModal}
          onSubmit={() => {
            aksi.lengkapiModal.resolve(aksi.lengkapiModal.entries);
            aksi.setLengkapiModal(null);
          }}
        />
      )}

      {typeof document !== "undefined" && chatTrx && (
        <ChatPanelTransaksi
          key={chatTrx.id}
          trx={chatTrx}
          onClose={() => setChatTrx(null)}
          onRead={onChatRead}
          belumDibaca={chatBadge.perTrx?.[chatTrx.id] || 0}
          userId={userId}
        />
      )}

      {typeof document !== "undefined" &&
        editBayarIdx !== null &&
        detailTrx?.pembayaran?.riwayatBayar?.[editBayarIdx] && (
          <ModalEditBayar
            key={editBayarIdx}
            trx={detailTrx}
            entri={detailTrx.pembayaran.riwayatBayar[editBayarIdx]}
            onClose={() => setEditBayarIdx(null)}
            onSimpan={aksi.simpanEditBayar}
          />
        )}
    {editTrx && (
        <ModalEditTransaksi
          key={editTrx.id}
          trx={editTrx}
          trxAwal={trx}
          loading={loadingAktif}
          setLoading={(v) => setLoadingAktif(Boolean(v))}
          onClose={() => setEditTrx(null)}
          onSaved={() => setRefresh((r) => r + 1)}
        />
      )}
      {cetakData && (
        <InvoiceView data={cetakData} onClose={() => setCetakData(null)} />
      )}
    </>
  );
}