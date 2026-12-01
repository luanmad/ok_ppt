# 用本机 PowerPoint 导出幻灯片预览图（开发/Windows 环境）
# 生产（Linux 容器）用 LibreOffice headless → PDF → pdftoppm，见 docs/部署手册.md
#
# 用法： powershell -File scripts/generate-previews.ps1 -Pages 6
#        powershell -File scripts/generate-previews.ps1 -PlanFile data/preview-plan.json -Width 1600
param(
  [string]$PlanFile = "data/preview-plan.json",
  [int]$Pages = 6,
  [int]$Width = 1280,
  [int]$Height = 720
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$PlanPath = if ([System.IO.Path]::IsPathRooted($PlanFile)) { $PlanFile } else { Join-Path $Root $PlanFile }
$PreviewRoot = Join-Path $Root "data\materials\preview"
$ManifestPath = Join-Path $Root "data\preview-manifest.json"

if (-not (Test-Path -LiteralPath $PlanPath)) { throw "未找到任务清单：$PlanPath" }
$plan = Get-Content -LiteralPath $PlanPath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $plan -or $plan.Count -eq 0) { throw "任务清单为空，请先运行 node scripts/plan-previews.mjs" }

New-Item -ItemType Directory -Force -Path $PreviewRoot | Out-Null

$manifest = @()
$ppt = $null
$opened = 0
try {
  $ppt = New-Object -ComObject PowerPoint.Application
  try { $ppt.Visible = $true } catch {}
  try { $ppt.WindowState = 1 } catch {}

  foreach ($item in $plan) {
    $code = $item.code
    $source = $item.path
    $pageLimit = if ($item.pages) { [Math]::Min([int]$item.pages, $Pages) } else { $Pages }
    $outDir = Join-Path $PreviewRoot $code
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    $entry = [ordered]@{ code = $code; pages = @(); width = $Width; height = $Height; error = $null }

    try {
      $pres = $ppt.Presentations.Open($source, $true, $false, $false)
      $total = [Math]::Min($pres.Slides.Count, $pageLimit)
      for ($i = 1; $i -le $total; $i++) {
        $file = Join-Path $outDir "p$i.jpg"
        $pres.Slides.Item($i).Export($file, "JPG", $Width, $Height) | Out-Null
        if (Test-Path -LiteralPath $file) {
          $entry.pages += [ordered]@{ pageNo = $i; file = "$code/p$i.jpg" }
        }
      }
      $pres.Close()
      $opened++
    }
    catch {
      $entry.error = $_.Exception.Message
      try { if ($pres) { $pres.Close() } } catch {}
    }
    $manifest += [pscustomobject]$entry
    Write-Host ("[{0}/{1}] {2} 导出 {3} 页" -f $manifest.Count, $plan.Count, $code, $entry.pages.Count)
  }
}
finally {
  if ($ppt) { try { $ppt.Quit() } catch {} }
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null
  $manifest | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $ManifestPath -Encoding UTF8
  # 去掉 BOM，避免 Node 端 JSON.parse 失败
  $json = [IO.File]::ReadAllText($ManifestPath, [Text.Encoding]::UTF8)
  [IO.File]::WriteAllText($ManifestPath, $json, (New-Object Text.UTF8Encoding($false)))
  Write-Host "已写出清单：$ManifestPath（成功 $opened 个）"
}
