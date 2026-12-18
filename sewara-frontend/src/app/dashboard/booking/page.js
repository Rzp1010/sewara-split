"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { getTransactionById } from "@/features/transactions/api";
import { useNotify } from "@/components/NotificationProvider";
import LoadingOverlay from "@/components/LoadingOverlay";
import BatalBookingModal from "@/features/booking/components/BatalBookingModal";
import FormBookingBaru from "@/features/booking/components/FormBookingBaru";
import ModalEditTransaksi from "@/features/booking/components/ModalEditTransaksi";
import JadwalAktif from "@/features/booking/components/JadwalAktif";
import { useBookingData } from "@/features/booking/hooks/useBookingData";
import { useCariJadwal } from "@/features/booking/hooks/useCariJadwal";
import { useBatalBooking } from "@/features/booking/hooks/useBatalBooking";

const InvoiceView = dynamic(() => import("@/components/InvoiceView"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin"></div>
      <span className="text-[var(--text-secondary)]">Memuat invoice...</span>
    </div>
  ),
});

export default function BookingPage() {
  const { notify, confirmChoice } = useNotify();
  const [editModal, setEditModal] = useState(null);
  const [cetakData, setCetakData] = useState(null);

  const { inv, trx, loading, setLoading, loadError, refreshData } =
    useBookingData({ notify });
  const { cariJadwal, setCariJadwal, jadwalAktif } = useCariJadwal(trx);
  const { batalModal, setBatalModal, bukaBatal, prosesBatalBooking } =
    useBatalBooking({ setLoading, refreshData, notify });

  async function bukaInvoice(t) {
    try {
      const penuh = await getTransactionById(t.id);
      if (penuh) setCetakData(penuh);
    } catch (err) {
      console.error("[Booking] Invoice error:", err);
      notify("Gagal memuat invoice.", "error");
    }
  }

  return (
    <div className="ui-v2">
      {loadError && (
        <div className="ui-booking-alert ui-booking-alert--danger flex-wrap items-center justify-between">
          <span>Gagal memuat data booking. Periksa koneksi lalu muat ulang.</span>
          <button
            type="button"
            onClick={refreshData}
            className="ui-button ui-button--sm ui-button--danger"
          >
            Muat ulang
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <FormBookingBaru
            mode="page"
            daftarAktif={trx}
            katalog={inv}
            notify={notify}
            confirmChoice={confirmChoice}
            onSukses={refreshData}
          />
        </div>

        <JadwalAktif
          jadwalAktif={jadwalAktif}
          cariJadwal={cariJadwal}
          setCariJadwal={setCariJadwal}
          onEdit={setEditModal}
          onInvoice={bukaInvoice}
        />
      </div>

      {editModal && (
        <ModalEditTransaksi
          key={editModal.id}
          trx={editModal}
          invAwal={inv}
          trxAwal={trx}
          loading={loading}
          setLoading={setLoading}
          onClose={() => setEditModal(null)}
          onSaved={refreshData}
          onBatalkan={bukaBatal}
        />
      )}

      {cetakData && (
        <InvoiceView data={cetakData} onClose={() => setCetakData(null)} />
      )}
      {batalModal && (
        <BatalBookingModal
          transaction={batalModal}
          onConfirm={prosesBatalBooking}
          onClose={() => setBatalModal(null)}
        />
      )}
      {loading && (
        <LoadingOverlay
          teks={loading}
          subteks="Mohon tunggu, jangan tutup halaman ini..."
        />
      )}
    </div>
  );
}
