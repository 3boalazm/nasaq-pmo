# PMO Platform - Firebase Rules & Indexes Deployment Script
# Run from: D:\Project Management Tool\pmo-platform
# Usage: .\deploy-firebase.ps1

$ProjectDir = "D:\Project Management Tool\pmo-platform"
$ProjectId  = "pmo-platform-27233"

Set-Location $ProjectDir

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  PMO Platform - Firebase Deployment" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check firebase-tools
Write-Host "[1/4] Checking Firebase CLI..." -ForegroundColor Yellow

$fbVersion = $null
try {
    $fbVersion = firebase --version
} catch {
    $fbVersion = $null
}

if (-not $fbVersion) {
    Write-Host "  Firebase CLI not found. Installing..." -ForegroundColor Yellow
    npm install -g firebase-tools
} else {
    Write-Host "  Firebase CLI: $fbVersion" -ForegroundColor Green
}

# 2. Set Firebase project
Write-Host ""
Write-Host "[2/4] Setting Firebase project..." -ForegroundColor Yellow

firebase use $ProjectId

if ($LASTEXITCODE -ne 0) {
    Write-Host "  Firebase project selection failed. Run: firebase login" -ForegroundColor Red
    exit 1
}

Write-Host "  Project: $ProjectId" -ForegroundColor Green

# 3. Deploy Firestore Rules
Write-Host ""
Write-Host "[3/4] Deploying Firestore Rules..." -ForegroundColor Yellow

firebase deploy --only firestore:rules --project $ProjectId

if ($LASTEXITCODE -eq 0) {
    Write-Host "  Rules deployed successfully!" -ForegroundColor Green
} else {
    Write-Host "  Rules deployment failed." -ForegroundColor Red
    exit 1
}

# 4. Deploy Firestore Indexes
Write-Host ""
Write-Host "[4/4] Deploying Firestore Indexes..." -ForegroundColor Yellow

firebase deploy --only firestore:indexes --project $ProjectId

if ($LASTEXITCODE -eq 0) {
    Write-Host "  Indexes deployed successfully!" -ForegroundColor Green
} else {
    Write-Host "  Indexes deployment failed." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  Done! Reload your browser to test." -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host ""
