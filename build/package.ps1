[CmdletBinding()]
param([string]$OutputDirectory)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$dist=Join-Path $root 'dist'
if(!$OutputDirectory){$OutputDirectory=Join-Path $root 'artifacts'}
[void][IO.Directory]::CreateDirectory($OutputDirectory)
$destination=(Resolve-Path -LiteralPath $OutputDirectory).Path
$version=(Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') -Encoding utf8|ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Expected a three-part release version.'}
$name="NAI-Viewfinder-$version"
$exe=Get-Item -LiteralPath (Join-Path $dist 'NAI取景台.exe')
if($exe.VersionInfo.ProductVersion -ne "$version.0"){throw 'Build the corresponding Windows host first.'}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function New-VerifiedBundle {
    param([string]$Base,[string[]]$Files,[string]$Target,[string]$Folder)
    $basePath=(Resolve-Path -LiteralPath $Base).Path.TrimEnd('\')
    $prefix=$basePath+'\'
    $filesSeen=@{}
    foreach($file in $Files){
        if($file -notmatch '^[\p{L}\p{N}_.\-/]+$' -or $file -match '(^|/)\.\.(/|$)|^/|(^|/)(\.git|node_modules|_temp|artifacts)(/|$)'){throw "Invalid file name $file"}
        $path=[IO.Path]::GetFullPath((Join-Path $basePath $file))
        if(!$path.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw "Outside release tree: $file"}
        $entry=Get-Item -Force -LiteralPath $path
        if($entry.PSIsContainer -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Not a plain file: $file"}
        if($filesSeen.ContainsKey($file)){throw "Duplicate file: $file"}
        $filesSeen[$file]=$path
    }
    $stream=[IO.File]::Open($Target,[IO.FileMode]::Create,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
    try {
        $archive=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true,[Text.Encoding]::UTF8)
        try {
            foreach($file in $Files){
                $entry=$archive.CreateEntry("$Folder/$file",[IO.Compression.CompressionLevel]::Optimal)
                $entry.LastWriteTime=[DateTimeOffset]::new(2027,1,1,0,0,0,[TimeSpan]::Zero)
                $sourceFile=[IO.File]::OpenRead($filesSeen[$file])
                try{
                    $outputStream=$entry.Open()
                    try{$sourceFile.CopyTo($outputStream)}finally{$outputStream.Dispose()}
                }finally{$sourceFile.Dispose()}
            }
        }finally{$archive.Dispose()}
    }finally{$stream.Dispose()}
    $archive=[IO.Compression.ZipFile]::OpenRead($Target)
    try{
        if($archive.Entries.Count -ne $filesSeen.Count){throw 'File count differs'}
        foreach($file in $Files){
            $entry=$archive.GetEntry("$Folder/$file")
            if(!$entry){throw "Missing file: $file"}
            $stream=$entry.Open()
            try{
                $hash=[Security.Cryptography.SHA256]::Create()
                try{$digest=[BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','')}finally{$hash.Dispose()}
                if($digest -ne (Get-FileHash -LiteralPath $filesSeen[$file] -Algorithm SHA256).Hash){throw "Archive verification failed: $file"}
            }finally{$stream.Dispose()}
        }
    }finally{$archive.Dispose()}
    Write-Host "Verified $($filesSeen.Count) files in $([IO.Path]::GetFileName($Target))"
}
$sourceFiles=@(Get-Content -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'source-files.txt') | Where-Object {$_ -and !$_.StartsWith('#')})
$winFiles=@('LICENSE','NAI取景台.exe','NAI取景台.html','使用说明.txt','第三方许可.txt','runtime/LICENSE.txt','runtime/NOTICE.txt',
 'runtime/Microsoft.Web.WebView2.Core.dll','runtime/Microsoft.Web.WebView2.WinForms.dll','runtime/WebView2Loader.dll')
$srcZip=Join-Path $destination "$name-source.zip"
$winZip=Join-Path $destination "$name-windows-x64.zip"
$page=Join-Path $destination "$name.html"
New-VerifiedBundle -Base $root -Files $sourceFiles -Target $srcZip -Folder $name
New-VerifiedBundle -Base $dist -Files $winFiles -Target $winZip -Folder 'NAI-Viewfinder'
Copy-Item -LiteralPath (Join-Path $dist 'NAI取景台.html') -Destination $page -Force
$sums=foreach($f in @($srcZip,$winZip,$page)){
    (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+[IO.Path]::GetFileName($f)
}
[IO.File]::WriteAllText((Join-Path $destination 'SHA256SUMS.txt'),($sums -join [char]10)+[char]10,[Text.Encoding]::ASCII)
Write-Host "Ready: $destination"
