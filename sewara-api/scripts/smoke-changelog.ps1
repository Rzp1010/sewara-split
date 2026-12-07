# smoke-changelog.ps1 — uji /api/changelog (publik + admin superadmin + sidik)
#
# Menyisipkan satu akun superadmin SEMENTARA untuk tes (seed bersama tidak
# disentuh supaya jumlah profil di smoke lain tidak bergeser). Akun & baris
# changelog dihapus lagi di blok finally.

$ErrorActionPreference = 'Stop'

$root   = Split-Path -Parent $PSScriptRoot
$apiExe = Join-Path $root '.data\bin\sewara-api.exe'
$apiURL = 'http://127.0.0.1:8099'
$tmpDir = Join-Path $env:TEMP 'opencode'
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

$dockerBin = "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin"
$env:PATH = "$dockerBin;$env:PATH"

$adminId = 'c0000000-0000-0000-0000-000000000001'
$adminEmail = 'superadmin@staging.local'
$userId = 'c0000000-0000-0000-0000-000000000002'
$userEmail = 'owner-chg@staging.local'

function Invoke-Api([string]$method, [string]$path, [string]$cookie, [string]$body) {
    $outFile = Join-Path $tmpDir 'api-out.bin'
    $curlArgs = @('-s', '--max-time', '15', '-o', $outFile, '-w', '%{http_code}', '-X', $method)
    if ($cookie) { $curlArgs += @('-H', "Cookie: sewara_session=$cookie") }
    if ($body) {
        $bodyFile = Join-Path $tmpDir 'api-body.json'
        [System.IO.File]::WriteAllText($bodyFile, $body, (New-Object System.Text.UTF8Encoding($false)))
        $curlArgs += @('-H', 'Content-Type: application/json', '--data-binary', "@$bodyFile")
    }
    $curlArgs += "$apiURL$path"
    $status = [int](curl.exe @curlArgs)
    $respBody = Get-Content $outFile -Raw -ErrorAction SilentlyContinue
    return [pscustomobject]@{ Status = $status; Body = $respBody }
}

function Get-SessionCookie([string]$email) {
    $jar = Join-Path $tmpDir 'session.txt'
    Remove-Item $jar -ErrorAction SilentlyContinue
    $body = "{`"email`":`"$email`",`"password`":`"Rahasia123`"}"
    $bodyFile = Join-Path $tmpDir 'login-body.json'
    [System.IO.File]::WriteAllText($bodyFile, $body, (New-Object System.Text.UTF8Encoding($false)))
    $status = [int](curl.exe -s --max-time 15 -o NUL -w '%{http_code}' -c $jar -H 'Content-Type: application/json' --data-binary "@$bodyFile" "$apiURL/api/auth/login")
    if ($status -ne 200) { throw "Login $email gagal (HTTP $status)" }
    $isian = Get-Content $jar -Raw
    if ($isian -match 'sewara_session\s+([^\s]+)') { return $Matches[1] }
    throw "Cookie tidak ditemukan setelah login $email"
}

Write-Host 'Menyiapkan binari...'
$goExe = @("$env:ProgramFiles\Go\bin\go.exe", "$env:LOCALAPPDATA\Programs\Go\bin\go.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $goExe) { throw 'go tidak ditemukan' }

Push-Location $root
try {
    $env:CGO_ENABLED = '0'
    & $goExe build -o $apiExe ./cmd/api
    if ($LASTEXITCODE -ne 0) { throw 'go build gagal' }
}
finally { Pop-Location }

Write-Host 'Menyiapkan Docker staging...'
& (Join-Path $PSScriptRoot 'docker-staging.ps1') start | Out-Null

# Container lama tidak memuat migration baru saat 'start'. Terapkan 0013 bila
# belum tercatat di ledger (tanpa reset — hindari recreate yang boros disk).
$ledger = docker exec sewara-staging-db psql -U sewara -d sewara -tAc "SELECT count(*) FROM public.schema_migrations WHERE filename='0013_app_changelog.sql'"
if ($ledger.Trim() -ne '1') {
    Write-Host 'Menerapkan migrations/0013_app_changelog.sql...'
    $oldEA = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $migOut = (Get-Content (Join-Path $root 'migrations\0013_app_changelog.sql') -Raw |
        docker exec -i sewara-staging-db psql -U sewara -d sewara -v ON_ERROR_STOP=1 2>&1 | Out-String)
    $migCode = $LASTEXITCODE
    $ErrorActionPreference = $oldEA
    if ($migCode -ne 0) { throw "application 0013 gagal (exit $migCode): $migOut" }
    docker exec sewara-staging-db psql -U sewara -d sewara -c "INSERT INTO public.schema_migrations (filename) VALUES ('0013_app_changelog.sql') ON CONFLICT DO NOTHING" 2>&1 | Out-Null
}

# Akun superadmin sementara + bersihkan changelog.
$hash = '$2a$10$GCmHsmqVk3cqwXmf0AVWueY8h0JHD1zo0mr.tl0F/CH0dI/01mYEu'
docker exec sewara-staging-db psql -U sewara -d sewara -c "
DELETE FROM public.app_changelog;
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES
  ('$adminId', '$adminEmail', '$hash', now()),
  ('$userId', '$userEmail', '$hash', now())
ON CONFLICT (id) DO UPDATE SET encrypted_password='$hash', email_confirmed_at=now();
INSERT INTO public.profiles (user_id, email, role, nama_lengkap, username, nama_invoice, is_active) VALUES
  ('$adminId', '$adminEmail', 'superadmin', 'Super Admin', 'superadmin', 'Super Admin', true),
  ('$userId', '$userEmail', 'owner', 'Owner Uji', 'owner-uji', 'Owner Uji', true)
ON CONFLICT (user_id) DO UPDATE SET role=EXCLUDED.role, is_active=true;
" 2>&1 | Out-Null

$env:DATABASE_URL = 'postgres://sewara:sewara123@127.0.0.1:5433/sewara?sslmode=disable'
$env:ADDR = '127.0.0.1:8099'
$env:APP_ENV = 'development'

$api = Start-Process -FilePath $apiExe -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $root '.data\api.out.log') `
    -RedirectStandardError (Join-Path $root '.data\api.err.log')

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 300
    if ((curl.exe -s -o NUL -w '%{http_code}' --max-time 2 "$apiURL/api/health") -eq '200') { $ready = $true; break }
}
if (-not $ready) {
    if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
    Get-Content (Join-Path $root '.data\api.err.log') -Tail 20 -ErrorAction SilentlyContinue
    throw 'API tidak siap'
}

try {
    Write-Host ''
    Write-Host '=== Login owner A + superadmin ==='
    $cookieA = Get-SessionCookie $userEmail
    $cookieS = Get-SessionCookie $adminEmail
    Write-Host 'Login berhasil'
    Write-Host ''

    $hasil = @()
    function Add-Hasil([string]$nama, [int]$dapat, [int]$harap, [string]$info) {
        $script:hasil += [pscustomobject]@{
            Skenario = $nama; Status = $dapat; Harap = $harap
            Hasil = $(if ($dapat -eq $harap) { 'LOLOS' } else { 'GAGAL' }); Info = $info
        }
    }

    # Belum login.
    $r = Invoke-Api 'GET' '/api/changelog' $null $null
    Add-Hasil 'GET publik tanpa cookie -> 401' $r.Status 401 ''

    $r = Invoke-Api 'GET' '/api/changelog/admin' $null $null
    Add-Hasil 'GET admin tanpa cookie -> 401' $r.Status 401 ''

    # GET publik kosong (belum ada yang tayang).
    $r = Invoke-Api 'GET' '/api/changelog' $cookieA $null
    $pub = ($r.Body | ConvertFrom-Json).data
    $kosong = $r.Status -eq 200 -and @($pub.items).Count -eq 0 -and $pub.sig -eq ''
    Add-Hasil 'GET publik (kosong) -> 0 item & sig kosong' ([int]$kosong) 1 "HTTP=$($r.Status) sig='$($pub.sig)'"

    # Guard: owner bukan superadmin.
    $r = Invoke-Api 'GET' '/api/changelog/admin' $cookieA $null
    Add-Hasil 'GET admin sbg owner -> 403' $r.Status 403 ''

    $r = Invoke-Api 'PUT' '/api/changelog/admin' $cookieA '{"items":[]}'
    Add-Hasil 'PUT admin sbg owner -> 403' $r.Status 403 ''

    # Superadmin: baca (kosong) lalu tulis 2 item (1 tayang, 1 draf).
    $r = Invoke-Api 'GET' '/api/changelog/admin' $cookieS $null
    $adm = ($r.Body | ConvertFrom-Json).data
    $admKosong = $r.Status -eq 200 -and @($adm.items).Count -eq 0
    Add-Hasil 'GET admin sbg superadmin (kosong) -> 0 item' ([int]$admKosong) 1 "HTTP=$($r.Status)"

    $payload = '{"items":[{"judul":"Fitur chat internal","cara_pakai":"Buka transaksi lalu klik ikon chat.","detail":"Catatan per invoice untuk owner/CS/gudang.","tampil":true,"urutan":0},{"judul":"Draf belum tayang","cara_pakai":"","detail":"","tampil":false,"urutan":1}]}'
    $r = Invoke-Api 'PUT' '/api/changelog/admin' $cookieS $payload
    $adm = ($r.Body | ConvertFrom-Json).data
    $putOK = $r.Status -eq 200 -and @($adm.items).Count -eq 2
    Add-Hasil 'PUT superadmin 2 item -> tersimpan' ([int]$putOK) 1 "HTTP=$($r.Status)"

    # Validasi: judul kosong -> 400.
    $r = Invoke-Api 'PUT' '/api/changelog/admin' $cookieS '{"items":[{"judul":"   ","detail":"","cara_pakai":"","tampil":true,"urutan":0}]}'
    Add-Hasil 'PUT judul kosong -> 400' $r.Status 400 ''

    # Publik hanya melihat item yang tayang + sig terisi.
    $r = Invoke-Api 'GET' '/api/changelog' $cookieA $null
    $pub = ($r.Body | ConvertFrom-Json).data
    $sig1 = $pub.sig
    $pubOK = $r.Status -eq 200 -and @($pub.items).Count -eq 1 -and $pub.items[0].judul -eq 'Fitur chat internal' -and $sig1 -ne ''
    Add-Hasil 'GET publik -> 1 item tayang & sig terisi' ([int]$pubOK) 1 "HTTP=$($r.Status) sig='$sig1'"

    # Edit item yang tayang -> sidik berubah.
    Start-Sleep -Milliseconds 20
    $payload2 = '{"items":[{"judul":"Fitur chat internal","cara_pakai":"Buka transaksi lalu klik ikon chat.","detail":"Detail diubah.","tampil":true,"urutan":0},{"judul":"Draf belum tayang","cara_pakai":"","detail":"","tampil":false,"urutan":1}]}'
    $r = Invoke-Api 'PUT' '/api/changelog/admin' $cookieS $payload2
    $r2 = Invoke-Api 'GET' '/api/changelog' $cookieA $null
    $pub2 = ($r2.Body | ConvertFrom-Json).data
    $sig2 = $pub2.sig
    $sigChanged = $r.Status -eq 200 -and $sig2 -ne '' -and $sig2 -ne $sig1
    Add-Hasil 'Edit item tayang -> sidik berubah' ([int]$sigChanged) 1 "sig1='$sig1' sig2='$sig2'"

    # Semua jadi draf -> publik kosong lagi.
    $payload3 = '{"items":[{"judul":"Fitur chat internal","cara_pakai":"","detail":"","tampil":false,"urutan":0}]}'
    $r = Invoke-Api 'PUT' '/api/changelog/admin' $cookieS $payload3
    $r2 = Invoke-Api 'GET' '/api/changelog' $cookieA $null
    $pub3 = ($r2.Body | ConvertFrom-Json).data
    $unpublish = $r.Status -eq 200 -and @($pub3.items).Count -eq 0 -and $pub3.sig -eq ''
    Add-Hasil 'Semua jadi draf -> publik 0 & sig kosong' ([int]$unpublish) 1 "HTTP=$($r2.Status) sig='$($pub3.sig)'"

    Write-Host ''
    $hasil | Format-Table -AutoSize | Out-String | Write-Host

    $gagal = @($hasil | Where-Object { $_.Hasil -ne 'LOLOS' }).Count
    if ($gagal -gt 0) { Write-Host "$gagal skenario GAGAL"; exit 1 }
    Write-Host 'Semua skenario lolos.'
}
finally {
    if ($api -and -not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
    # Bersihkan superadmin & changelog sementara (jaga smoke lain tidak terpengaruh).
    docker exec sewara-staging-db psql -U sewara -d sewara -c "
DELETE FROM public.app_changelog;
DELETE FROM public.profiles WHERE user_id IN ('$adminId','$userId');
DELETE FROM auth.users WHERE id IN ('$adminId','$userId');
" 2>$null | Out-Null
    & (Join-Path $PSScriptRoot 'docker-staging.ps1') stop | Out-Null
}
