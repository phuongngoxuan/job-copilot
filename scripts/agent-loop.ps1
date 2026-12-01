<#
.SYNOPSIS
  Vòng lặp agent: mỗi vòng Claude làm 1 task trong backlog → mở PR → GitHub CI + AI review → auto-merge.

.EXAMPLE
  .\scripts\agent-loop.ps1 -MaxTasks 3
  .\scripts\agent-loop.ps1 -MaxTasks 10 -MaxTurns 150 -MaxConsecutiveBlocked 2

.NOTES
  Dừng khẩn cấp: tạo file STOP ở thư mục gốc (New-Item STOP). Vòng lặp dừng trước task kế tiếp.
  Log: logs/agent/<thời gian>.json + logs/agent/summary.md
  Gói Pro có giới hạn usage theo chu kỳ ~5 giờ; khi hết, claude trả lỗi → vòng lặp dừng. Chạy lại sau khi reset.
#>
param(
  [int]$MaxTasks = 3,
  [int]$MaxTurns = 120,
  [int]$MaxConsecutiveBlocked = 2,
  [int]$WaitForMergeMinutes = 20
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$logDir = Join-Path $root "logs/agent"
New-Item -ItemType Directory -Force $logDir | Out-Null
$summary = Join-Path $logDir "summary.md"
$prompt = Get-Content (Join-Path $root ".claude/prompts/next-task.md") -Raw -Encoding UTF8
$blockedInARow = 0

function Write-Summary($line) {
  $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
  Add-Content -Path $summary -Value "- $stamp $line" -Encoding UTF8
  Write-Host $line
}

for ($i = 1; $i -le $MaxTasks; $i++) {
  if (Test-Path (Join-Path $root "STOP")) { Write-Summary "Có file STOP → dừng."; break }

  # Working tree phải sạch, đứng ở main mới nhất
  $dirty = git status --porcelain
  if ($dirty) { Write-Summary "Working tree chưa sạch → dừng. Kiểm tra tay: git status"; break }
  git switch main | Out-Null
  git pull --ff-only | Out-Null

  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $logFile = Join-Path $logDir "$stamp.json"
  Write-Host "=== Vòng $i/$MaxTasks — $stamp ==="

  claude -p $prompt --permission-mode acceptEdits --max-turns $MaxTurns --output-format json |
    Out-File -FilePath $logFile -Encoding utf8
  if ($LASTEXITCODE -ne 0) { Write-Summary "claude thoát với mã $LASTEXITCODE (có thể hết usage limit hoặc lỗi) → dừng. Log: $logFile"; break }

  try { $res = Get-Content $logFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Write-Summary "Không đọc được log JSON → dừng."; break }
  $lastLine = ($res.result -split "`n" | Where-Object { $_.Trim() } | Select-Object -Last 1).Trim()
  $cost = $res.total_cost_usd
  Write-Summary "$lastLine (turns: $($res.num_turns), ước tính: $cost USD)"

  if ($lastLine -match "^NO_TASKS_LEFT") { break }
  if ($lastLine -match "^BLOCKED") {
    $blockedInARow++
    if ($blockedInARow -ge $MaxConsecutiveBlocked) { Write-Summary "$blockedInARow task BLOCKED liên tiếp → dừng để người xem docs/tasks/blocked.md"; break }
    continue
  }
  $blockedInARow = 0

  # Chờ PR được merge để task sau xây trên code mới nhất
  if ($lastLine -match "PR#(\d+)") {
    $pr = $Matches[1]
    $deadline = (Get-Date).AddMinutes($WaitForMergeMinutes)
    do {
      Start-Sleep -Seconds 60
      $state = gh pr view $pr --json state --jq ".state"
    } while ($state -eq "OPEN" -and (Get-Date) -lt $deadline)
    if ($state -ne "MERGED") { Write-Summary "PR#$pr chưa merge sau $WaitForMergeMinutes phút (state=$state) → dừng để người xem."; break }
    Write-Summary "PR#$pr đã merge."
  }
}

Write-Host "Xong. Xem $summary"
