-- 0013_app_changelog.sql — changelog aplikasi global (dikelola superadmin)
--
-- Tabel GLOBAL lintas tenant: isinya pembaruan APLIKASI, bukan data bisnis.
-- Karena itu tidak ada kolom user_id/owner_id dan tidak memakai pola
-- "own_or_owner". Baca = semua user aktif; tulis = hanya superadmin.
--
-- Ledger dicatat runner (scripts/staging-db.ps1 / install.sh). JANGAN menulis
-- INSERT INTO schema_migrations di dalam file ini.

BEGIN;

CREATE TABLE IF NOT EXISTS public.app_changelog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  judul text NOT NULL,
  detail text NOT NULL DEFAULT '',
  cara_pakai text NOT NULL DEFAULT '',
  tampil boolean NOT NULL DEFAULT false,
  urutan integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_changelog ENABLE ROW LEVEL SECURITY;

-- Baca: semua user aktif (modal "Apa yang baru" butuh).
DROP POLICY IF EXISTS app_changelog_select ON public.app_changelog;
CREATE POLICY app_changelog_select
  ON public.app_changelog FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.user_id = auth.uid() AND profiles.is_active)
  );

-- Tulis: hanya superadmin.
DROP POLICY IF EXISTS app_changelog_write ON public.app_changelog;
CREATE POLICY app_changelog_write
  ON public.app_changelog FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.user_id = auth.uid() AND profiles.role = 'superadmin' AND profiles.is_active)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.user_id = auth.uid() AND profiles.role = 'superadmin' AND profiles.is_active)
  );

COMMIT;
