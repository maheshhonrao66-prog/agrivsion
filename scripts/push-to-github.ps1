# Pushes AgriVision to GitHub step by step, stopping on any problem.
#
# Usage (from the project folder):
#   powershell -ExecutionPolicy Bypass -File scripts\push-to-github.ps1 -Message "what you changed"
# Without -Message it only checks and pushes commits that already exist.
param([string]$Message = '')

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:GCM_INTERACTIVE = 'always'

function Step($n, $text) { Write-Host "`n=== Step ${n}: $text ===" -ForegroundColor Cyan }
function Fail($text) { Write-Host "STOPPED: $text" -ForegroundColor Red; exit 1 }
function Git-Do { & git @args; if ($LASTEXITCODE) { Fail "git $($args -join ' ') failed" } }

Step 1 'Check the project is a git repository linked to GitHub'
$remote = git remote get-url origin 2>$null
if (-not $remote) { Fail 'No GitHub remote named origin.' }
$branch = git rev-parse --abbrev-ref HEAD
Write-Host "Remote: $remote   Branch: $branch"

Step 2 'List changed files'
$changes = git status --porcelain
if ($changes) { $changes } else { Write-Host '(no changed files)' }

if ($changes) {
  if (-not $Message) { Fail 'There are changes: run again with -Message "what you changed".' }

  Step 3 'Stage the changes (.gitignore keeps .env, keys, APKs and builds out)'
  Git-Do add -A

  Step 4 'Safety check: no secrets in what will be uploaded'
  $staged = git diff --cached --name-only
  $blockedFiles = $staged | Where-Object { $_ -match '(^|/)\.env($|\.)(?!.*example)|\.jks$|\.keystore$|keystore\.properties$|\.pem$' }
  if ($blockedFiles) { git reset -q; Fail "Secret files staged: $($blockedFiles -join ', ')" }
  $secretPattern = '(GEMINI_API_KEY|DATA_GOV_IN_API_KEY|JWT_SECRET|DATABASE_URL|storePassword|keyPassword)\s*=\s*[^\s$`"''<]{8,}|AIza[0-9A-Za-z_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(ql)?://[^:\s]+:[^@\s]+@'
  $hits = git diff --cached -U0 | Where-Object { $_ -like '+*' -and $_ -notlike '+++*' } | Select-String -Pattern $secretPattern
  if ($hits) { git reset -q; Fail "Possible secret in the changes ($($hits.Count) line(s)). Nothing was committed." }
  Write-Host "OK: $(@($staged).Count) file(s), no secrets found."

  Step 5 'Save a commit'
  $msgFile = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($msgFile, $Message, (New-Object Text.UTF8Encoding $false))
  try { Git-Do commit -q -F $msgFile } finally { Remove-Item $msgFile -ErrorAction SilentlyContinue }
  git log --oneline -1
} else {
  Write-Host 'Skipping steps 3-5: nothing new to commit.'
}

Step 6 'Get the latest from GitHub and put local commits on top'
Git-Do fetch -q origin
$behind = [int](git rev-list --count "HEAD..origin/$branch")
if ($behind -gt 0) { Git-Do pull -q --rebase origin $branch; Write-Host "Added $behind commit(s) from GitHub." } else { Write-Host 'Already up to date with GitHub.' }

Step 7 'Upload to GitHub'
$ahead = [int](git rev-list --count "origin/$branch..HEAD")
if ($ahead -eq 0) { Write-Host 'Nothing to upload: GitHub already has everything.' }
else { Git-Do push -q origin $branch; Write-Host "Uploaded $ahead commit(s)." }

Step 8 'Confirm GitHub matches this computer'
Git-Do fetch -q origin
if ((git rev-parse HEAD) -eq (git rev-parse "origin/$branch")) {
  Write-Host "DONE: GitHub is up to date at $(git rev-parse --short HEAD)." -ForegroundColor Green
} else { Fail 'GitHub and this computer differ after the push.' }
