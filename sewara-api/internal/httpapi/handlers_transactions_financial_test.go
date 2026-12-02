package httpapi

import (
	"encoding/json"
	"testing"

	"github.com/Rzp1010/sewara-split/sewara-api/internal/db"
)

func TestPerluKonfirmasiPerubahanFinansial(t *testing.T) {
	diskon, err := json.Marshal(map[string]any{"totalDiskon": 50000, "sumberDiskon": "member"})
	if err != nil {
		t.Fatal(err)
	}
	stored := &db.TransactionDetail{
		Transaction: db.Transaction{Biaya: 50000, TotalAkhir: 0, Diskon: diskon},
	}

	cases := []struct {
		name string
		body map[string]any
		want bool
	}{
		{"status only with echoed unchanged totals", map[string]any{"status": "Disewa", "biaya": float64(50000), "total_akhir": float64(0), "diskon": map[string]any{"totalDiskon": float64(50000), "sumberDiskon": "member"}}, false},
		{"changed total", map[string]any{"total_akhir": float64(1000)}, true},
		{"changed discount", map[string]any{"diskon": map[string]any{"totalDiskon": float64(49000)}}, true},
		{"unchanged total only", map[string]any{"total_akhir": float64(0)}, false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := perluKonfirmasiPerubahanFinansial(tc.body, stored); got != tc.want {
				t.Fatalf("perluKonfirmasiPerubahanFinansial() = %v, want %v", got, tc.want)
			}
		})
	}
}
