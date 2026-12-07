param(
  [string]$Message = "deploy: ship latest cha=-0999999999999
)

# !deploy — commit, push and watch the cloud deployment.
# Usage: .\!deploy.ps1 "feat: something"

$ErrorActionPreference = "Stop"

git add -A
if (git diff --cached --quiet) {
  Write-Host "No staged changes to commit."
} else {
  git commit -m $Message
}

$branch = git branch --show-current
git push origin $branch

$remote = git remote get-url origin
if ($remote -match 'github\.com[:/]([^/]+)/([^\.]+)(\.git)?$') {
  $owner = $Matches[1]
  $repo = $Matches[2]
} else {
  Write-Host "Pushed $branch. Could not parse GitHub remote; open Actions manually."
  exit 0
}

$headSha = git rev-parse HEAD
# Watch only the Deploy workflow so a CI/perf run for the same commit is not
# mistaken for the deployment.
$api = "https://api.github.com/repos/$owner/$repo/actions/workflows/ci-deploy.yml/runs?branch=$branch&per_page=5"
Write-Host "Watching $api for $headSha"

for ($attempt = 0; $attempt -lt 60; $attempt++) {
  try {
    $run = Invoke-RestMethod -Uri $api -Headers @{ "User-Agent" = "crewww-deploy" }
    $latest = $run.workflow_runs | Where-Object { $_.head_sha -eq $headSha } | Select-Object -First 1
    if (-not $latest) {
      Write-Host "Waiting for the new run for this commit..."
    } else {
      Write-Host "Run $($latest.run_number): $($latest.status) / $($latest.conclusion)"
      if ($latest.status -eq "completed") {
        if ($latest.conclusion -eq "success") {
          Write-Host "Deployment succeeded: $($latest.html_url)"
        } else {
          Write-Warning "Deployment ended with $($latest.conclusion): $($latest.html_url)"
        }
        exit 0
      }
    }
  } catch {
    Write-Warning "Could not read Actions status: $($_.Exception.Message)"
  }
  Start-Sleep -Seconds 10
}

Write-Warning "Timed out watching deployment. Check $api"
