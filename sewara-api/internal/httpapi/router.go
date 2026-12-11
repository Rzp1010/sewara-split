package httpapi

import (
	"log/slog"
	"net/http"

	"github.com/Rzp1010/sewara-split/sewara-api/internal/config"
	"github.com/Rzp1010/sewara-split/sewara-api/internal/db"
	"github.com/Rzp1010/sewara-split/sewara-api/internal/mail"
	"github.com/Rzp1010/sewara-split/sewara-api/internal/storage"
)

// Server memegang dependensi secara eksplisit. Tidak ada global atau singleton.
type Server struct {
	cfg    config.Config
	log    *slog.Logger
	db     *db.DB
	store  *storage.Store
	tg     *telegramSender
	mailer mail.Sender
}

func New(cfg config.Config, log *slog.Logger, database *db.DB, store *storage.Store) http.Handler {
	sender, err := mail.New(mail.Config{
		Driver: cfg.MailDriver,
		Host:   cfg.SMTPHost,
		Port:   cfg.SMTPPort,
		User:   cfg.SMTPUser,
		Pass:   cfg.SMTPPass,
		From:   cfg.SMTPFrom,
	})
	if err != nil {
		log.Warn("pengirim email tidak aktif", "err", err)
	}

	s := &Server{cfg: cfg, log: log, db: database, store: store, tg: newTelegramSender(cfg), mailer: sender}

	mux := http.NewServeMux()

	// Rute ditulis eksplisit per method. Penambahan route baru masuk daftar ini
	// dan harus terdaftar di docs/endpoint-matrix.md.
	mux.HandleFunc("GET /api/health", s.handleHealth)
	mux.HandleFunc("POST /api/auth/login", s.handleLogin)
	mux.HandleFunc("POST /api/auth/register", s.handleRegister)
	mux.HandleFunc("POST /api/auth/logout", s.requireAuth(s.handleLogout))
	mux.HandleFunc("GET /api/auth/callback", s.handleAuthCallback)
	mux.HandleFunc("POST /api/auth/resend-verification", s.handleResendVerification)
	mux.HandleFunc("GET /api/auth/me", s.requireAuth(s.handleMe))
	mux.HandleFunc("GET /api/settings", s.requireAuth(s.handleSettingsGet))
	mux.HandleFunc("POST /api/settings", s.requireAuth(s.handleSettingsPost))
	mux.HandleFunc("GET /api/member-types", s.requireAuth(s.handleMemberTypesGet))
	mux.HandleFunc("POST /api/member-types", s.requireAuth(s.handleMemberTypesPost))
	mux.HandleFunc("PATCH /api/member-types/{id}", s.requireAuth(s.handleMemberTypesPatch))
	mux.HandleFunc("DELETE /api/member-types/{id}", s.requireAuth(s.handleMemberTypesDelete))
	mux.HandleFunc("GET /api/profiles", s.requireAuth(s.handleProfilesGet))
	mux.HandleFunc("GET /api/dashboard", s.requireAuth(s.handleDashboardGet))
	mux.HandleFunc("GET /api/inventory", s.requireAuth(s.handleInventoryGet))
	mux.HandleFunc("POST /api/inventory", s.requireAuth(s.handleInventoryPost))
	mux.HandleFunc("POST /api/inventory/bulk-delete", s.requireAuth(s.handleInventoryBulkDelete))
	mux.HandleFunc("PATCH /api/inventory/{id}", s.requireAuth(s.handleInventoryPatch))
	mux.HandleFunc("DELETE /api/inventory/{id}", s.requireAuth(s.handleInventoryDelete))

	// Blacklist. `check` didaftarkan sebelum `{id}` supaya path statis tidak
	// tertangkap sebagai id — ServeMux memilih pola paling spesifik, tapi urutan
	// tulis yang eksplisit membuat niatnya terbaca.
	mux.HandleFunc("GET /api/blacklist", s.requireAuth(s.handleBlacklistGet))
	mux.HandleFunc("POST /api/blacklist", s.requireAuth(s.handleBlacklistPost))
	mux.HandleFunc("GET /api/blacklist/check", s.requireAuth(s.handleBlacklistCheck))
	mux.HandleFunc("POST /api/blacklist/upload", s.requireAuth(s.handleBlacklistUpload))
	mux.HandleFunc("GET /api/blacklist/header", s.requireAuth(s.handleBlacklistHeader))
	mux.HandleFunc("PATCH /api/blacklist/{id}", s.requireAuth(s.handleBlacklistPatch))
	mux.HandleFunc("DELETE /api/blacklist/{id}", s.requireAuth(s.handleBlacklistDelete))

	// Promo.
	mux.HandleFunc("GET /api/promo", s.requireAuth(s.handlePromoGet))
	mux.HandleFunc("POST /api/promo", s.requireAuth(s.handlePromoPost))
	mux.HandleFunc("POST /api/promo/validate", s.requireAuth(s.handlePromoValidate))
	mux.HandleFunc("POST /api/promo/use", s.requireAuth(s.handlePromoUse))
	mux.HandleFunc("PATCH /api/promo/{id}", s.requireAuth(s.handlePromoPatch))
	mux.HandleFunc("DELETE /api/promo/{id}", s.requireAuth(s.handlePromoDelete))

	// Pelanggan.
	mux.HandleFunc("GET /api/pelanggan", s.requireAuth(s.handlePelangganGet))
	mux.HandleFunc("POST /api/pelanggan", s.requireAuth(s.handlePelangganPost))
	mux.HandleFunc("PATCH /api/pelanggan/{id}", s.requireAuth(s.handlePelangganPatch))
	mux.HandleFunc("DELETE /api/pelanggan/{id}", s.requireAuth(s.handlePelangganDelete))
	mux.HandleFunc("POST /api/pelanggan/upload", s.requireAuth(s.handlePelangganUpload))
	mux.HandleFunc("GET /api/pelanggan/photo", s.requireAuth(s.handlePelangganPhoto))

	// Members.
	mux.HandleFunc("GET /api/members", s.requireAuth(s.handleMembersGet))
	mux.HandleFunc("POST /api/members", s.requireAuth(s.handleMembersPost))
	mux.HandleFunc("PATCH /api/members/{id}", s.requireAuth(s.handleMembersPatch))
	mux.HandleFunc("DELETE /api/members/{id}", s.requireAuth(s.handleMembersDelete))

	// Member (berkas).
	mux.HandleFunc("POST /api/member/upload", s.requireAuth(s.handleMemberUpload))
	mux.HandleFunc("GET /api/member/photo", s.requireAuth(s.handleMemberPhoto))

	// Transactions.
	mux.HandleFunc("GET /api/transactions", s.requireAuth(s.handleTransactionsGet))
	mux.HandleFunc("POST /api/transactions", s.requireAuth(s.handleTransactionsPost))
	mux.HandleFunc("GET /api/transactions/{id}", s.requireAuth(s.handleTransactionsDetailGet))
	mux.HandleFunc("PATCH /api/transactions/{id}", s.requireAuth(s.handleTransactionsDetailPatch))
	mux.HandleFunc("POST /api/transactions/{id}/paksa-selesai", s.requireAuth(s.handleTransactionsPaksaSelesai))
	mux.HandleFunc("POST /api/transactions/{id}/kembali", s.requireAuth(s.handleTransactionsKembali))

	// Transaction items.
	mux.HandleFunc("GET /api/transaction-items", s.requireAuth(s.handleTransactionItemsGet))
	mux.HandleFunc("POST /api/transaction-items", s.requireAuth(s.handleTransactionItemsPost))

	// Chat tenant. Setiap route baru wajib terdaftar di docs/endpoint-matrix.md.
	mux.HandleFunc("GET /api/chat", s.requireAuth(s.handleChatGet))
	mux.HandleFunc("POST /api/chat", s.requireAuth(s.handleChatPost))
	mux.HandleFunc("GET /api/chat/unread", s.requireAuth(s.handleChatUnread))
	mux.HandleFunc("POST /api/chat/read", s.requireAuth(s.handleChatRead))
	mux.HandleFunc("DELETE /api/chat/{id}", s.requireAuth(s.handleChatDelete))

	// Changelog aplikasi (global, lintas tenant). GET untuk semua user; /admin
	// khusus superadmin. Pola ServeMux eksak, jadi /api/changelog/admin tidak
	// bentrok dengan /api/changelog.
	mux.HandleFunc("GET /api/changelog", s.requireAuth(s.handleChangelogGet))
	mux.HandleFunc("GET /api/changelog/admin", s.requireAuth(s.handleChangelogAdminGet))
	mux.HandleFunc("PUT /api/changelog/admin", s.requireAuth(s.handleChangelogAdminPut))

	// Logs. `GET /api/logs/login` tidak bentrok dengan `GET /api/logs`:
	// ServeMux mencocokkan pola tanpa trailing slash secara eksak.
	mux.HandleFunc("GET /api/logs", s.requireAuth(s.handleLogsGet))
	mux.HandleFunc("POST /api/logs", s.requireAuth(s.handleLogsPost))
	mux.HandleFunc("DELETE /api/logs", s.requireAuth(s.handleLogsDelete))
	mux.HandleFunc("GET /api/logs/login", s.requireAuth(s.handleLogsLoginGet))

	// Manajemen (dashboard/admin). `GET /api/admin/logs` tidak bentrok dengan
	// `GET /api/admin/users` — pola ServeMux eksak tanpa trailing slash.
	mux.HandleFunc("GET /api/dashboard/manajemen", s.requireAuth(s.handleManajemenGet))
	mux.HandleFunc("GET /api/admin/users", s.requireAuth(s.handleAdminUsersGet))
	mux.HandleFunc("POST /api/admin/users", s.requireAuth(s.handleAdminUsersPost))
	mux.HandleFunc("PATCH /api/admin/users", s.requireAuth(s.handleAdminUsersPatch))
	mux.HandleFunc("DELETE /api/admin/users", s.requireAuth(s.handleAdminUsersDelete))
	mux.HandleFunc("GET /api/admin/logs", s.requireAuth(s.handleAdminLogsGet))
	mux.HandleFunc("POST /api/admin/data", s.requireAuth(s.handleAdminDataPost))

	// Pembayaran.
	mux.HandleFunc("GET /api/pembayaran/export", s.requireAuth(s.handlePembayaranExport))
	mux.HandleFunc("GET /api/pembayaran/photo", s.requireAuth(s.handlePembayaranPhoto))
	mux.HandleFunc("POST /api/pembayaran/purge", s.handlePembayaranPurge)
	mux.HandleFunc("GET /api/pembayaran/reminder", s.requireAuth(s.handlePembayaranReminder))
	mux.HandleFunc("POST /api/pembayaran/reminder-ack", s.requireAuth(s.handlePembayaranAck))
	mux.HandleFunc("POST /api/pembayaran/upload", s.requireAuth(s.handlePembayaranUpload))

	// Invoice.
	mux.HandleFunc("POST /api/invoice-counter", s.requireAuth(s.handleInvoiceCounterPost))
	mux.HandleFunc("GET /api/invoice/header", s.requireAuth(s.handleInvoiceHeaderGet))
	mux.HandleFunc("POST /api/invoice/header", s.requireAuth(s.handleInvoiceHeaderPost))
	mux.HandleFunc("DELETE /api/invoice/header", s.requireAuth(s.handleInvoiceHeaderDelete))

	// Eksternal (telegram + webhook). Pola tanpa method + hanyaPOST supaya
	// GET/PUT membalas 405 (bukan tertelan fallback "/"), meniru route Next yang
	// hanya mengekspor POST.
	mux.HandleFunc("/api/telegram/test", hanyaPOST(s.requireAuth(s.handleTelegramTest)))
	mux.HandleFunc("/api/telegram/webhook", hanyaPOST(s.handleTelegramWebhook))
	mux.HandleFunc("/api/webhooks/payment", hanyaPOST(s.handlePaymentWebhook))

	// Fallback supaya 404 tetap memakai envelope standar, bukan teks polos.
	mux.HandleFunc("/", s.handleNotFound)

	return s.recoverPanic(s.logRequests(cors(s.cfg.CORSOrigins, mux)))
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if err := s.db.Ping(r.Context()); err != nil {
		s.log.Error("health: database tidak terjangkau", "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{
			"status": "degraded",
			"env":    s.cfg.Env,
		})
		return
	}
	writeSuccess(w, http.StatusOK, map[string]string{
		"status": "ok",
		"env":    s.cfg.Env,
	})
}

func (s *Server) handleNotFound(w http.ResponseWriter, r *http.Request) {
	writeError(w, http.StatusNotFound, CodeNotFound, "Endpoint tidak ditemukan.")
}
