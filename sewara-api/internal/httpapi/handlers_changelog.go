package httpapi

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/Rzp1010/sewara-split/sewara-api/internal/db"
)

// handleChangelogGet: GET /api/changelog — untuk semua user login.
// Mengembalikan item yang ditampilkan plus `sig` (sidik versi). Frontend
// menampilkan modal "Apa yang baru" bila `sig` berbeda dari yang tersimpan.
func (s *Server) handleChangelogGet(w http.ResponseWriter, r *http.Request, me db.Identity) {
	items, sig, err := s.db.ChangelogPublik(r.Context(), me.UserID)
	if err != nil {
		s.log.Error("gagal membaca changelog", "err", err)
		writeError(w, http.StatusInternalServerError, CodeInternalError, "Terjadi kesalahan server. Coba lagi.")
		return
	}
	sigStr := ""
	if sig != nil {
		sigStr = sig.UTC().Format(time.RFC3339Nano)
	}
	if items == nil {
		items = []db.ChangelogItem{}
	}
	writeSuccess(w, http.StatusOK, map[string]any{"items": items, "sig": sigStr})
}

// handleChangelogAdminGet: GET /api/changelog/admin — dokumen penuh (superadmin).
func (s *Server) handleChangelogAdminGet(w http.ResponseWriter, r *http.Request, me db.Identity) {
	if me.Role != "superadmin" {
		writeError(w, http.StatusForbidden, CodeForbidden, "Hanya superadmin yang boleh mengelola changelog.")
		return
	}
	items, err := s.db.ListChangelog(r.Context(), me.UserID)
	if err != nil {
		s.log.Error("gagal membaca changelog admin", "err", err)
		writeError(w, http.StatusInternalServerError, CodeInternalError, "Terjadi kesalahan server. Coba lagi.")
		return
	}
	if items == nil {
		items = []db.ChangelogItem{}
	}
	writeSuccess(w, http.StatusOK, map[string]any{"items": items})
}

// handleChangelogAdminPut: PUT /api/changelog/admin — timpa seluruh daftar
// (superadmin). "Tampil" adalah satu-satunya kontrol publikasi: simpan dengan
// tampil=false untuk draf, centang untuk menayangkan.
func (s *Server) handleChangelogAdminPut(w http.ResponseWriter, r *http.Request, me db.Identity) {
	if me.Role != "superadmin" {
		writeError(w, http.StatusForbidden, CodeForbidden, "Hanya superadmin yang boleh mengelola changelog.")
		return
	}

	var body struct {
		Items []db.ChangelogItem `json:"items"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, bodyBesar)).Decode(&body); err != nil {
		writeValidationError(w, "Body tidak valid.", nil)
		return
	}

	for i := range body.Items {
		body.Items[i].Judul = strings.TrimSpace(body.Items[i].Judul)
		if body.Items[i].Judul == "" {
			writeValidationError(w, "Judul pembaruan wajib diisi.", nil)
			return
		}
	}

	if err := s.db.ReplaceChangelog(r.Context(), me.UserID, body.Items); err != nil {
		s.log.Error("gagal menyimpan changelog", "err", err)
		writeError(w, http.StatusInternalServerError, CodeInternalError, "Terjadi kesalahan server. Coba lagi.")
		return
	}

	items, err := s.db.ListChangelog(r.Context(), me.UserID)
	if err != nil {
		s.log.Error("gagal membaca changelog setelah simpan", "err", err)
		writeError(w, http.StatusInternalServerError, CodeInternalError, "Terjadi kesalahan server. Coba lagi.")
		return
	}
	if items == nil {
		items = []db.ChangelogItem{}
	}
	writeSuccess(w, http.StatusOK, map[string]any{"items": items})
}
