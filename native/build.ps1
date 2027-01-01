[CmdletBinding()]
param(
    [string]$SdkArchive,
    [switch]$Offline
)
# Build the x64 WinForms host. Only the pinned NuGet package is used.
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$out=Join-Path $root 'dist'
$runtime=Join-Path $out 'runtime'
$cache=Join-Path $root '_temp'
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler -PathType Leaf)) {throw 'Requires Windows x64 and the .NET Framework C# compiler.'}
if (!(Test-Path -LiteralPath (Join-Path $out 'NAI取景台.html') -PathType Leaf)) {throw 'Run npm run build first.'}
[void][IO.Directory]::CreateDirectory($runtime)
[void][IO.Directory]::CreateDirectory($cache)
$version='1.0.2903.40'
$package="microsoft.web.webview2.$version.nupkg"
$sha='EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'
if (!$SdkArchive) {
    $SdkArchive=Join-Path $cache $package
    if (!(Test-Path -LiteralPath $SdkArchive -PathType Leaf)) {
        if ($Offline) {throw 'Provide the pinned WebView2 .nupkg with -SdkArchive.'}
        [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/$package" -OutFile $SdkArchive
    }
}
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $SdkArchive).Hash -ne $sha) {throw 'WebView2 package hash mismatch. Provide the pinned NuGet archive.'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $SdkArchive).Path)
try {
    foreach ($name in @(
        'LICENSE.txt','NOTICE.txt','lib/net462/Microsoft.Web.WebView2.Core.dll',
        'lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll'
    )){
        $entry=$zip.GetEntry($name)
        if (!$entry) {throw "Missing WebView2 entry $name"}
        $path=Join-Path $runtime ([IO.Path]::GetFileName($name))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$path,$true)
    }
} finally {$zip.Dispose()}

$src=Join-Path $PSScriptRoot 'Host.cs'
$exe=Join-Path $out 'NAI取景台.exe'
$manifest=Join-Path $PSScriptRoot 'app.manifest'
$icon=Join-Path $PSScriptRoot 'app.ico'
$opts=@(
    '/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/warn:4',
    "/out:$exe","/win32manifest:$manifest","/win32icon:$icon",
    '/reference:System.dll','/reference:System.Core.dll','/reference:System.Drawing.dll',
    '/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',
    "/reference:$runtime\Microsoft.Web.WebView2.Core.dll","/reference:$runtime\Microsoft.Web.WebView2.WinForms.dll"
)
& $compiler @opts $src
if ($LASTEXITCODE -ne 0) {throw 'Windows build failed.'}
Get-Item -LiteralPath $exe | Select-Object Name,Length
