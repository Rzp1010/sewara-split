package db

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrTransisiTidakSah ditandai saat status transaksi tidak cocok dengan mode
// pengembalian (mis. "kembali" pada transaksi yang sudah Selesai).
var ErrTransisiTidakSah = errors.New("status transaksi tidak sah untuk pengembalian")

// KembaliEntry adalah satu baris checklist pengembalian dari client.
// Unit ber-S/N: Aksesoris=false + IDBarang+SN. Aksesoris: Aksesoris=true + Nama.
// Status: "kembali" | "belum" | "hilang".
type KembaliEntry struct {
	Aksesoris bool   `json:"aksesoris"`
	IDBarang  *int64 `json:"idBarang"`
	SN        string `json:"sn"`
	Nama      string `json:"nama"`
	Status    string `json:"status"`
	Kondisi   string `json:"kondisi"`
	Catatan   string `json:"catatan"`
}

// UnmarshalJSON menerima idBarang sebagai ANGKA maupun STRING. transactions.items
// lama menyimpan idBarang sebagai string; frontend menyalinnya apa adanya ke
// checklist, jadi decode harus toleran (kalau tidak: 400 "Body tidak valid").
func (e *KembaliEntry) UnmarshalJSON(b []byte) error {
	var aux struct {
		Aksesoris bool   `json:"aksesoris"`
		IDBarang  any    `json:"idBarang"`
		SN        string `json:"sn"`
		Nama      string `json:"nama"`
		Status    string `json:"status"`
		Kondisi   string `json:"kondisi"`
		Catatan   string `json:"catatan"`
	}
	if err := json.Unmarshal(b, &aux); err != nil {
		return err
	}
	e.Aksesoris = aux.Aksesoris
	e.SN = aux.SN
	e.Nama = aux.Nama
	e.Status = aux.Status
	e.Kondisi = aux.Kondisi
	e.Catatan = aux.Catatan
	if aux.IDBarang != nil {
		n := toInt64(aux.IDBarang)
		e.IDBarang = &n
	}
	return nil
}

// KembaliInput adalah payload POST /api/transactions/{id}/kembali.
// Denda TIDAK dikirim client: server yang menghitung (lihat hitungDenda). Client
// hanya memberi tahu apakah denda dibebaskan (waive_denda) dari dialog petugas.
type KembaliInput struct {
	WaiveDenda         bool           `json:"waive_denda"`
	WaktuKembaliAktual *time.Time     `json:"waktu_kembali_aktual"`
	Status             string         `json:"status"`
	Entries            []KembaliEntry `json:"entries"`
}

// snUnit adalah satu S/N milik sebuah barang di dalam transaksi.
type snUnit struct {
	idBarang int64
	sn       string
}

// kolomKembali menyalin daftar kolom RETURNING yang dipakai SaveTransaction /
// GetTransactionDetail agar bentuk hasil sama persis.
const kolomKembali = `id, id_transaksi, no_invoice, penyewa, hp_penyewa, alamat_penyewa, jaminan_sewa,
	waktu_ambil_rencana, waktu_kembali_rencana, waktu_ambil_aktual, waktu_kembali_aktual,
	status, items, denda, biaya, durasi_teks, total_akhir, pembayaran, "riwayatDilayani",
	dilayani_oleh, diskon, member_id, created_by, updated_by, dp_hangus, dp_hangus_aturan,
	printilan, user_id::text, created_at, updated_at`

// KembalikanBarang memproses serah-terima kembali dalam SATU transaksi DB:
// status induk, riwayat, dan mutasi inventory.sns/kondisi_sn commit bersama —
// tak ada state setengah jalan bila salah satu langkah gagal.
//
// Baris transaksi dikunci (SELECT ... FOR UPDATE) supaya dua panggilan
// bersamaan terserialisasi; yang kedua membaca status sudah berubah dan ditolak
// guard transisi. Mutasi inventory memakai ekspresi SQL (bukan baca-lalu-tulis
// di Go) sehingga dua transaksi berbeda pada barang yang sama tidak saling timpa.
//
// Mode ditentukan status saat ini:
//   - "Disewa"        -> terima: isi waktu_kembali_aktual + denda, append
//     "terima"/"terima_kurang". S/N "belum"/"hilang" DITAHAN dari inventory.sns.
//   - "Belum Selesai" -> lengkapi: append "lengkapi", S/N terpilih dikembalikan.
//
// Status dari client dipakai apa adanya (enum dijaga handler) — cermin PATCH
// transaksi generik yang juga mempercayai client soal status.
func (d *DB) KembalikanBarang(ctx context.Context, userID string, id int64, namaPelayan string, in KembaliInput) (*Transaction, error) {
	tenantID, err := d.TenantID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("membaca tenant id: %w", err)
	}

	var result Transaction
	err = d.InTenant(ctx, userID, func(q Querier) error {
		var statusSekarang string
		var rencana *time.Time
		var itemsSnapshot json.RawMessage
		if err := q.QueryRow(ctx,
			`SELECT status, waktu_kembali_rencana, items FROM transactions WHERE id = $1 AND user_id = $2::uuid FOR UPDATE`,
			id, tenantID).Scan(&statusSekarang, &rencana, &itemsSnapshot); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ErrNotFound
			}
			return err
		}

		lengkapi := statusSekarang == "Belum Selesai"
		if !lengkapi && statusSekarang != "Disewa" {
			return ErrTransisiTidakSah
		}

		// add/del = S/N yang ditambah/dicabut dari pool tiap barang.
		// kondisiAdd/kondisiDel = perubahan kondisi_sn tiap barang.
		add := map[int64][]string{}
		del := map[int64][]string{}
		kondisiAdd := map[int64]map[string]any{}
		kondisiDel := map[int64][]string{}
		var kurang []map[string]any
		var kembali []map[string]any

		if lengkapi {
			for _, e := range in.Entries {
				if s := strings.TrimSpace(e.Status); s != "" && s != "kembali" {
					continue
				}
				var idb any
				if !e.Aksesoris && e.IDBarang != nil {
					idb = *e.IDBarang
					add[*e.IDBarang] = append(add[*e.IDBarang], e.SN)
				}
				kembali = append(kembali, map[string]any{
					"aksesoris": e.Aksesoris, "idBarang": idb, "sn": e.SN, "nama": e.Nama,
				})
			}
		} else {
			items, err := itemsSNDalamTx(ctx, q, id, tenantID)
			if err != nil {
				return err
			}
			entri := map[string]KembaliEntry{}
			for _, e := range in.Entries {
				entri[kunciEntry(e.IDBarang, e.SN)] = e
			}
			for _, u := range items {
				e, ok := entri[kunciEntry(&u.idBarang, u.sn)]
				st := "kembali"
				if ok && strings.TrimSpace(e.Status) != "" {
					st = strings.TrimSpace(e.Status)
				}
				if st == "kembali" {
					add[u.idBarang] = append(add[u.idBarang], u.sn)
					if ok && e.Kondisi != "" {
						if e.Kondisi == "baik" {
							kondisiDel[u.idBarang] = append(kondisiDel[u.idBarang], u.sn)
						} else {
							if kondisiAdd[u.idBarang] == nil {
								kondisiAdd[u.idBarang] = map[string]any{}
							}
							kondisiAdd[u.idBarang][u.sn] = map[string]any{
								"kondisi": e.Kondisi, "catatan": nullIfEmpty(e.Catatan),
							}
						}
					}
				} else {
					del[u.idBarang] = append(del[u.idBarang], u.sn)
				}
			}
			// Aksesoris + unit belum/hilang masuk daftar kurang.
			for _, e := range in.Entries {
				st := strings.TrimSpace(e.Status)
				if st == "" || st == "kembali" {
					continue
				}
				var idb any
				if !e.Aksesoris && e.IDBarang != nil {
					idb = *e.IDBarang
				}
				kurang = append(kurang, map[string]any{
					"aksesoris": e.Aksesoris, "idBarang": idb, "sn": e.SN, "nama": e.Nama, "status": st,
				})
			}
		}

		// Terapkan mutasi inventory — satu UPDATE per barang, atomik per baris.
		ids := map[int64]bool{}
		for k := range add {
			ids[k] = true
		}
		for k := range del {
			ids[k] = true
		}
		for k := range kondisiAdd {
			ids[k] = true
		}
		for k := range kondisiDel {
			ids[k] = true
		}
		for iid := range ids {
			if _, err := q.Exec(ctx, `
				UPDATE inventory
				SET sns = (
						SELECT coalesce(jsonb_agg(DISTINCT v), '[]'::jsonb)
						FROM jsonb_array_elements_text(coalesce(sns, '[]'::jsonb) || $2::jsonb) AS v
						WHERE v <> ALL($3::text[])
					),
				    kondisi_sn = (coalesce(kondisi_sn, '{}'::jsonb) || $4::jsonb) - $5::text[],
				    updated_at = now()
				WHERE id = $1 AND user_id = $6::uuid`,
				iid, jsonArrString(add[iid]), orEmptyStrings(del[iid]),
				jsonObjString(kondisiAdd[iid]), orEmptyStrings(kondisiDel[iid]), tenantID); err != nil {
				return fmt.Errorf("memperbarui inventory %d: %w", iid, err)
			}
		}

		// Entri riwayat.
		tgl := time.Now().UTC().Format(time.RFC3339)
		var entriBaru map[string]any
		switch {
		case lengkapi:
			entriBaru = map[string]any{"aksi": "lengkapi", "nama": namaPelayan, "tgl": tgl, "kembali": kembali}
		case len(kurang) > 0:
			entriBaru = map[string]any{"aksi": "terima_kurang", "nama": namaPelayan, "tgl": tgl, "kurang": kurang}
		default:
			entriBaru = map[string]any{"aksi": "terima", "nama": namaPelayan, "tgl": tgl}
		}
		entriJSON, err := json.Marshal(entriBaru)
		if err != nil {
			return fmt.Errorf("menyusun entri riwayat: %w", err)
		}

		// Status induk. Terima: waktu + denda + total_akhir ikut; lengkapi: sisanya
		// dibiarkan. Ada yang kurang -> dipaksa "Belum Selesai" (tak boleh lunas
		// penuh selama unit belum kembali).
		status := strings.TrimSpace(in.Status)
		if lengkapi {
			if status == "" {
				status = statusSekarang
			}
		} else {
			if len(kurang) > 0 {
				status = "Belum Selesai"
			} else if status == "" {
				status = "Belum Selesai"
			}
		}

		if lengkapi {
			err = scanTransactionKembali(q.QueryRow(ctx, `
				UPDATE transactions
				SET status = $3,
				    updated_at = now(),
				    dilayani_oleh = COALESCE(NULLIF($4, ''), dilayani_oleh),
				    "riwayatDilayani" = COALESCE("riwayatDilayani", '[]'::jsonb) || jsonb_build_array($5::jsonb)
				WHERE id = $1 AND user_id = $2::uuid
				RETURNING `+kolomKembali,
				id, tenantID, status, namaPelayan, string(entriJSON)), &result)
		} else {
			waktu := time.Now().UTC()
			if in.WaktuKembaliAktual != nil {
				waktu = *in.WaktuKembaliAktual
			}
			// Denda dihitung server dari snapshot booking + setting tenant.
			dendaNilai, errDenda := hitungDenda(ctx, q, tenantID, rencana, waktu, itemsSnapshot, in.WaiveDenda)
			if errDenda != nil {
				return errDenda
			}
			// total_akhir = biaya + denda (denda otoritas server).
			err = scanTransactionKembali(q.QueryRow(ctx, `
				UPDATE transactions
				SET status = $3,
				    waktu_kembali_aktual = $4::timestamptz,
				    denda = $5::double precision,
				    total_akhir = biaya + $5::double precision,
				    updated_at = now(),
				    dilayani_oleh = COALESCE(NULLIF($6, ''), dilayani_oleh),
				    "riwayatDilayani" = COALESCE("riwayatDilayani", '[]'::jsonb) || jsonb_build_array($7::jsonb)
				WHERE id = $1 AND user_id = $2::uuid
				RETURNING `+kolomKembali,
				id, tenantID, status, waktu, dendaNilai, namaPelayan, string(entriJSON)), &result)
		}
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ErrNotFound
			}
			return err
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("memproses pengembalian: %w", err)
	}
	return &result, nil
}

// itemsSNDalamTx mengumpulkan seluruh S/N milik transaksi dari transaction_items
// (sumber kebenaran server) — item satuan dari serial_number, item bundling dari
// assigned_components.
func itemsSNDalamTx(ctx context.Context, q Querier, txID int64, tenantID string) ([]snUnit, error) {
	rows, err := q.Query(ctx, `
		SELECT inventory_id, item_type, serial_number, assigned_components
		FROM transaction_items
		WHERE transaction_id = $1 AND user_id = $2::uuid
		ORDER BY id`, txID, tenantID)
	if err != nil {
		return nil, fmt.Errorf("membaca item transaksi: %w", err)
	}
	defer rows.Close()

	var out []snUnit
	for rows.Next() {
		var invID *int64
		var itemType, serial *string
		var assigned json.RawMessage
		if err := rows.Scan(&invID, &itemType, &serial, &assigned); err != nil {
			return nil, err
		}
		if itemType != nil && *itemType == "bundling" {
			for _, k := range parseAssignedSNs(assigned) {
				for _, s := range k.sns {
					out = append(out, snUnit{idBarang: k.idKomp, sn: s})
				}
			}
			continue
		}
		if invID == nil || serial == nil {
			continue
		}
		for _, s := range splitSNText(*serial) {
			out = append(out, snUnit{idBarang: *invID, sn: s})
		}
	}
	return out, rows.Err()
}

type komponenSN struct {
	idKomp int64
	sns    []string
}

// parseAssignedSNs membaca assigned_components ({idKomp, sns:[]}) dengan toleran
// terhadap tipe angka/string.
func parseAssignedSNs(raw json.RawMessage) []komponenSN {
	if len(raw) == 0 {
		return nil
	}
	var arr []map[string]any
	if err := json.Unmarshal(raw, &arr); err != nil {
		return nil
	}
	out := make([]komponenSN, 0, len(arr))
	for _, m := range arr {
		id := toInt64(m["idKomp"])
		if id == 0 {
			id = toInt64(m["idBarang"])
		}
		if id == 0 {
			continue
		}
		out = append(out, komponenSN{idKomp: id, sns: toStringSlice(m["sns"])})
	}
	return out
}

func kunciEntry(idBarang *int64, sn string) string {
	if idBarang == nil {
		return "a|" + sn
	}
	return strconv.FormatInt(*idBarang, 10) + "|" + sn
}

func splitSNText(teks string) []string {
	var out []string
	for _, s := range strings.Split(teks, ",") {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func jsonArrString(v []string) string {
	if len(v) == 0 {
		return "[]"
	}
	b, _ := json.Marshal(v)
	return string(b)
}

func jsonObjString(v map[string]any) string {
	if len(v) == 0 {
		return "{}"
	}
	b, _ := json.Marshal(v)
	return string(b)
}

// orEmptyStrings mengubah slice nil menjadi slice kosong supaya pgx mengirim
// array kosong, bukan NULL (NULL membuat `v <> ALL(...)` bernilai NULL).
func orEmptyStrings(v []string) []string {
	if v == nil {
		return []string{}
	}
	return v
}

// hitungDenda menghitung denda keterlambatan di server. Cermin rumus FE
// status/page.js (kebijakanTelat + telatEfek + ceil per jam) supaya angka yang
// tersimpan otoritatif dan konsisten.
//
// Tarif per jam diambil dari SNAPSHOT booking (items[].ref.denda) — bukan
// inventory terbaru — supaya sama dengan yang disepakati penyewa saat booking.
// waive = petugas memilih "Tanpa Denda". rencana nil -> denda 0 (samakan FE:
// tanggal tak valid membuat perhitungan NaN).
func hitungDenda(ctx context.Context, q Querier, tenantID string, rencana *time.Time, aktual time.Time, itemsSnapshot json.RawMessage, waive bool) (float64, error) {
	if waive || rencana == nil {
		return 0, nil
	}

	rows, err := q.Query(ctx, `
		SELECT key, coalesce(value, '')
		FROM settings
		WHERE user_id = $1::uuid
		  AND key IN ('kebijakan_telat', 'denda_aktif', 'denda_dispensasi_menit')`, tenantID)
	if err != nil {
		return 0, fmt.Errorf("membaca setting denda: %w", err)
	}
	defer rows.Close()

	var kebijakan string
	dendaAktifNol := false
	toleransi := 15.0
	for rows.Next() {
		var key, val string
		if err := rows.Scan(&key, &val); err != nil {
			return 0, err
		}
		val = strings.TrimSpace(val)
		switch key {
		case "kebijakan_telat":
			kebijakan = val
		case "denda_aktif":
			dendaAktifNol = val == "0"
		case "denda_dispensasi_menit":
			if v, e := strconv.ParseFloat(val, 64); e == nil {
				toleransi = v
			}
		}
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}

	mode := "perjam"
	if kebijakan != "" {
		mode = kebijakan
	} else if dendaAktifNol {
		mode = "tanpa"
	}

	telatEfek := aktual.Sub(*rencana).Minutes() - toleransi
	if mode != "perjam" || telatEfek <= 0 {
		return 0, nil
	}
	telatJam := math.Ceil(telatEfek / 60)

	var arr []map[string]any
	_ = json.Unmarshal(itemsSnapshot, &arr)
	sum := 0.0
	for _, e := range arr {
		ref, _ := e["ref"].(map[string]any)
		sum += toFloat(ref["denda"]) * toFloat(e["qty"])
	}
	return sum * telatJam, nil
}

// toFloat membaca angka dari JSON yang bisa berupa float, string, atau Number.
func toFloat(v any) float64 {
	switch n := v.(type) {
	case float64:
		return n
	case json.Number:
		f, _ := n.Float64()
		return f
	case string:
		f, _ := strconv.ParseFloat(strings.TrimSpace(n), 64)
		return f
	}
	return 0
}

func toInt64(v any) int64 {
	switch n := v.(type) {
	case float64:
		return int64(n)
	case json.Number:
		i, _ := n.Int64()
		return i
	case string:
		i, _ := strconv.ParseInt(n, 10, 64)
		return i
	}
	return 0
}

func toStringSlice(v any) []string {
	arr, ok := v.([]any)
	if !ok {
		if ss, ok := v.([]string); ok {
			return ss
		}
		return nil
	}
	out := make([]string, 0, len(arr))
	for _, e := range arr {
		if s, ok := e.(string); ok {
			out = append(out, s)
		}
	}
	return out
}

// scanTransactionKembali memetakan baris RETURNING kolomKembali ke Transaction.
func scanTransactionKembali(row interface{ Scan(dest ...any) error }, t *Transaction) error {
	return row.Scan(
		&t.ID, &t.IDTransaksi, &t.NoInvoice, &t.Penyewa, &t.HPPenyewa, &t.AlamatPenyewa,
		&t.JaminanSewa, &t.WaktuAmbilRencana, &t.WaktuKembaliRencana, &t.WaktuAmbilAktual,
		&t.WaktuKembaliAktual, &t.Status, &t.Items, &t.Denda, &t.Biaya, &t.DurasiTeks,
		&t.TotalAkhir, &t.Pembayaran, &t.RiwayatDilayani, &t.DilayaniOleh, &t.Diskon,
		&t.MemberID, &t.CreatedBy, &t.UpdatedBy, &t.DPHangus, &t.DPHangusAturan,
		&t.Printilan, &t.UserID, &t.CreatedAt, &t.UpdatedAt)
}
