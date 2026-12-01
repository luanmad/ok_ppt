# 本地一键开发（Windows PowerShell）
# 用法：npm run dev   或   powershell -File scripts/dev.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path 'apps/api/.env')) {
  Copy-Item 'apps/api/.env.example' 'apps/api/.env'
  Write-Host '已从 .env.example 生成 apps/api/.env（请按需修改 SMTP_AUTH_CODE 等）' -ForegroundColor Yellow
}

if (-not (Test-Path 'node_modules')) {
  Write-Host '首次运行：安装依赖…' -ForegroundColor Cyan
  npm install
}

if (-not (Test-Path 'data/db/app.db')) {
  Write-Host '未发现数据库，执行迁移与种子…' -ForegroundColor Cyan
  npm run db:migrate
  npm run db:seed
}

$shell = if (Get-Command pwsh -ErrorAction SilentlyContinue) { 'pwsh' } else { 'powershell' }

Write-Host '启动 API（3000）与 Web（5173）…' -ForegroundColor Cyan
Start-Process $shell -ArgumentList '-NoExit', '-Command', "Set-Location '$root\apps\api'; npm run start:dev"
Start-Sleep -Seconds 2
Start-Process $shell -ArgumentList '-NoExit', '-Command', "Set-Location '$root'; npm run dev:web"

Start-Sleep -Seconds 3
Start-Process 'http://localhost:5173/'

Write-Host ''
Write-Host '前端：http://localhost:5173' -ForegroundColor Green
Write-Host '接口：http://localhost:3000/api' -ForegroundColor Green
Write-Host '管理员：admin@okppt.local / Admin@123456（来自 apps/api/.env）' -ForegroundColor Green
