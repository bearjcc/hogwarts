# Agent task bootstrap — one objective, one branch, one worktree.
param(
  [Parameter(Mandatory = $true)]
  [string]$Name
)

$ErrorActionPreference = 'Stop'

$slug = ($Name -replace '[^a-zA-Z0-9]+', '-').Trim('-').ToLower()
if (-not $slug) {
  Write-Error 'Name must produce a non-empty slug.'
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

$branch = "feature/$slug"
$worktreePath = Join-Path (Split-Path $repoRoot -Parent) "hogwarts-wt-$slug"

Write-Host "Fetching origin..."
git -C $repoRoot fetch origin 2>$null

if (Test-Path $worktreePath) {
  Write-Error "Worktree already exists: $worktreePath"
}

Write-Host "Creating branch $branch and worktree at $worktreePath"
git -C $repoRoot worktree add -b $branch $worktreePath origin/main 2>$null
if ($LASTEXITCODE -ne 0) {
  git -C $repoRoot worktree add -b $branch $worktreePath
}

$taskFile = Join-Path $worktreePath 'TASK.md'
@(
  "# Task: $Name"
  ''
  "- Branch: ``$branch``"
  "- Worktree: ``$worktreePath``"
  ''
  '## Objective'
  ''
  '(describe one objective)'
  ''
  '## Verify'
  ''
  '```powershell'
  'cd web'
  'npm run verify'
  '```'
) | Set-Content -Path $taskFile -Encoding utf8

Write-Host ''
Write-Host 'Done. Open Cursor at:'
Write-Host "  $worktreePath"
Write-Host ''
Write-Host "Branch: $branch"
Write-Host "TASK.md created."
