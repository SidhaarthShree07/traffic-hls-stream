# Requires: ffmpeg in PATH. Install on Windows via:
# winget install --id=Gyan.FFmpeg -e -s winget

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path | Split-Path -Parent
Set-Location $root

$src = Join-Path $root 'vehicles.mp4'
$hlsDir = Join-Path $root 'public/hls'

if (!(Test-Path $src)) {
  Write-Error "vehicles.mp4 not found at $src"
}

New-Item -ItemType Directory -Force -Path $hlsDir | Out-Null

# 4-second segments, baseline profile for broad compatibility
$cmd = @(
  'ffmpeg', '-y', '-i', $src,
  '-c:v', 'h264', '-preset', 'veryfast', '-profile:v', 'baseline', '-level', '3.0',
  '-c:a', 'aac', '-ar', '44100', '-ac', '2',
  '-f', 'hls', '-hls_time', '4', '-hls_list_size', '0',
  '-hls_segment_filename', (Join-Path $hlsDir 'seg%03d.m2ts'),
  (Join-Path $hlsDir 'base.m3u8')
)

Write-Host "Running: $($cmd -join ' ')"
& $cmd[0] $cmd[1..($cmd.Length-1)]

Write-Host "HLS segments written to $hlsDir"
