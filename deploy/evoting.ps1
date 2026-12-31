# Menjalankan server E-Voting (aplikasi dan Caddy) di latar belakang.
#   npm run server start | stop | restart | status
param([ValidateSet('start', 'stop', 'restart', 'status')][string]$Action = 'status')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$run = Join-Path $PSScriptRoot '.run'
$state = Join-Path $run 'proses.json'

# PID bisa dipakai ulang Windows, jadi waktu mulai ikut dicocokkan sebelum proses dianggap milik kita.
function Get-ServerProcess {
  if (-not (Test-Path $state)) { return }
  foreach ($item in (Get-Content $state -Raw | ConvertFrom-Json)) {
    $p = Get-Process -Id $item.id -ErrorAction SilentlyContinue
    if ($p -and $p.StartTime.ToFileTimeUtc().ToString() -eq $item.mulai) { $p }
  }
}

function Stop-Server {
  $running = @(Get-ServerProcess)
  foreach ($p in $running) { Stop-Process -Id $p.Id -Force -Confirm:$false; $p.WaitForExit(5000) | Out-Null }
  if (Test-Path $state) { Remove-Item $state -Confirm:$false }
  "Berhenti: $($running.Count) proses."
}

function Start-Server {
  if (@(Get-ServerProcess).Count) { throw 'Server sudah berjalan. Gunakan restart.' }
  foreach ($file in '.env.local', 'deploy\.env.caddy', '.next\BUILD_ID') {
    if (-not (Test-Path (Join-Path $root $file))) { throw "Belum ada: $file. Ikuti DEPLOYMENT_LAN.md." }
  }
  $local = Join-Path $PSScriptRoot 'caddy.exe'
  $caddy = if (Test-Path $local) { $local } else { (Get-Command caddy -ErrorAction SilentlyContinue).Source }
  if (-not $caddy) { throw 'Caddy tidak ditemukan. Simpan sebagai deploy\caddy.exe.' }
  New-Item -ItemType Directory -Force $run | Out-Null
  $started = @()
  $commands = @(
    @{ nama = 'aplikasi'; file = (Get-Command node).Source; args = 'node_modules\next\dist\bin\next start -H 127.0.0.1 -p 3210' },
    @{ nama = 'caddy'; file = $caddy; args = 'run --config deploy\Caddyfile --envfile deploy\.env.caddy' }
  )
  foreach ($c in $commands) {
    $p = Start-Process $c.file -ArgumentList $c.args -WorkingDirectory $root -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $run "$($c.nama).log") -RedirectStandardError (Join-Path $run "$($c.nama).err.log")
    $started += @{ id = $p.Id; mulai = $p.StartTime.ToFileTimeUtc().ToString() }
    ConvertTo-Json -InputObject $started | Out-File $state -Encoding utf8
  }
  Start-Sleep 4
  if (@(Get-ServerProcess).Count -ne 2) {
    Stop-Server | Out-Null
    throw 'Server gagal menyala. Baca deploy\.run\*.err.log.'
  }
  'Server menyala. Jalankan "npm run check:server" untuk memeriksanya.'
}

switch ($Action) {
  'start' { Start-Server }
  'stop' { Stop-Server }
  'restart' { Stop-Server; Start-Server }
  'status' {
    $n = @(Get-ServerProcess).Count
    if ($n -eq 2) { 'Berjalan.' } else { "Tidak lengkap: $n dari 2 proses berjalan."; exit 1 }
  }
}
