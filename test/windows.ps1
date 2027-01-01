# Run the installed WinForms host with a separate invisible test profile.
# The test never reads live scenes, changes the clipboard or terminates processes.
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$folder=Join-Path $root 'dist'
$app=Join-Path $folder 'NAI取景台.exe'
$report=Join-Path $root '_temp\hosttest\result.json'
if (!(Test-Path -LiteralPath $app -PathType Leaf)) {throw 'Build the Windows application first.'}

function Start-ViewfinderCheck {
    param([string]$Mode)
    Start-Process -FilePath $app -ArgumentList @('--self-test',$Mode) -WorkingDirectory $folder -WindowStyle Hidden -PassThru
}

foreach ($mode in @('startup','window','repeat','page','shortcut')) {
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $first=Start-ViewfinderCheck $mode
    if ($mode -eq 'repeat') {
        $started=$false
        for ($i=0; $i -lt 160 -and !$first.HasExited; $i++) {
            if (Test-Path -LiteralPath $report -PathType Leaf) {
                try {
                    $initial=Get-Content -Raw -Encoding UTF8 -LiteralPath $report | ConvertFrom-Json
                    if ($initial.pid -eq $first.Id -and $initial.stage -eq 'starting') {
                        $started=$true
                        break
                    }
                } catch { }
            }
            Start-Sleep -Milliseconds 25
        }
        if (!$started) {throw 'Primary instance did not reach its initialization marker.'}
        $second=Start-ViewfinderCheck $mode
        if (!$second.WaitForExit(3500) -or $second.ExitCode -ne 0) {throw 'Repeated launch failed to return.'}
    }
    if (!$first.WaitForExit(55000)) {throw "Window still running in $mode mode."}
    $result=Get-Content -Raw -Encoding UTF8 -LiteralPath $report | ConvertFrom-Json
    if ($first.ExitCode -ne 0 -or !$result.ok) {throw "Startup or exit failed in $mode mode. $($result.error)"}
    if ($mode -ne 'startup') {
        if ($result.mode -ne $mode -or !$result.browserPid) {throw "Unexpected result for $mode"}
        if ($mode -eq 'repeat' -and $result.reactivations -ne 1) {throw 'Duplicate launch did not activate the existing instance.'}
        $browser=Get-Process -Id $result.browserPid -ErrorAction SilentlyContinue
        if ($browser -and $browser.ProcessName -eq 'msedgewebview2' -and !$browser.WaitForExit(6000)) {
            throw "The test WebView2 browser is still running after $mode."
        }
    }
    Write-Output "PASS $mode $($timer.ElapsedMilliseconds)ms"
}
