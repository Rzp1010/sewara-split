package db

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// ChangelogItem adalah satu baris pembaruan aplikasi. Tabelnya global (lintas
// tenant) dan hanya superadmin yang boleh menulis. Tag JSON snake_case wajib:
// frontend membaca nama field ini apa adanya.
type ChangelogItem struct {
	ID        string    `json:"id"`
	Judul     string    `json:"judul"`
	Detail    string    `json:"detail"`
	CaraPakai string    `json:"cara_pakai"`
	Tampil    bool      `json:"tampil"`
	Urutan    int       `json:"urutan"`
	UpdatedAt time.Time `json:"updated_at"`
}

const changelogKolom = `id::text, judul, detail, cara_pakai, tampil, urutan, updated_at`

func scanChangelog(rows pgx.Rows) ([]ChangelogItem, error) {
	var items []ChangelogItem
	for rows.Next() {
		var it ChangelogItem
		if err := rows.Scan(&it.ID, &it.Judul, &it.Detail, &it.CaraPakai, &it.Tampil, &it.Urutan, &it.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

// ListChangelog membaca semua baris changelog, untuk halaman kelola superadmin.
func (d *DB) ListChangelog(ctx context.Context, userID string) ([]ChangelogItem, error) {
	var items []ChangelogItem
	err := d.InTenant(ctx, userID, func(q Querier) error {
		rows, err := q.Query(ctx, `SELECT `+changelogKolom+` FROM app_changelog ORDER BY urutan, created_at`)
		if err != nil {
			return err
		}
		defer rows.Close()
		items, err = scanChangelog(rows)
		return err
	})
	if err != nil {
		return nil, err
	}
	return items, nil
}

// ChangelogPublik mengembalikan item yang tampil plus "sidik" = updated_at
// terbaru di antara item yang tampil. Frontend menampilkan modal "Apa yang baru"
// kalau sidik ini berbeda dari yang tersimpan per user. Sidik nil berarti belum
// ada pembaruan yang ditampilkan.
func (d *DB) ChangelogPublik(ctx context.Context, userID string) ([]ChangelogItem, *time.Time, error) {
	var items []ChangelogItem
	var sig *time.Time
	err := d.InTenant(ctx, userID, func(q Querier) error {
		rows, err := q.Query(ctx, `SELECT `+changelogKolom+` FROM app_changelog WHERE tampil ORDER BY urutan, created_at`)
		if err != nil {
			return err
		}
		defer rows.Close()
		items, err = scanChangelog(rows)
		if err != nil {
			return err
		}
		for i := range items {
			if sig == nil || items[i].UpdatedAt.After(*sig) {
				t := items[i].UpdatedAt
				sig = &t
			}
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return items, sig, nil
}

// ReplaceChangelog menimpa seluruh daftar changelog (superadmin). Ditulis dalam
// satu transaksi: hapus semua lalu sisipkan ulang. updated_at item yang tampil
// menjadi sidik baru, sehingga modal muncul lagi setelah perubahan — sedangkan
// item draf (tampil=false) tidak mengguncang sidik siapa pun.
func (d *DB) ReplaceChangelog(ctx context.Context, userID string, items []ChangelogItem) error {
	return d.InTenant(ctx, userID, func(q Querier) error {
		if _, err := q.Exec(ctx, `DELETE FROM app_changelog`); err != nil {
			return err
		}
		for i := range items {
			it := items[i]
			urutan := it.Urutan
			if urutan == 0 {
				urutan = i
			}
			if _, err := q.Exec(ctx,
				`INSERT INTO app_changelog (judul, detail, cara_pakai, tampil, urutan) VALUES ($1,$2,$3,$4,$5)`,
				it.Judul, it.Detail, it.CaraPakai, it.Tampil, urutan); err != nil {
				return err
			}
		}
		return nil
	})
}
