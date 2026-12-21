# Builds the AgriVision Android APK and publishes it at /downloads/agrivision.apk on the site.
#
# Needs: JDK 21 and the Android SDK (cmdline-tools) in %LOCALAPPDATA%\Android\Sdk.
# Usage (from the mobile folder):  npm run build:apk
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not $env:JAVA_HOME) {
  $jdk = Get-ChildItem 'C:\Program Files\Microsoft' -Directory -ErrorAction SilentlyContinue | Where-Object Name -like 'jdk-21*' | Select-Object -First 1
  if (-not $jdk) { throw 'JDK 21 not found. Install it with: winget install Microsoft.OpenJDK.21' }
  $env:JAVA_HOME = $jdk.FullName
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (-not (Test-Path (Join-Path $env:ANDROID_HOME 'cmdline-tools'))) { throw "Android SDK not found at $env:ANDROID_HOME" }
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
# Java tries IPv6 first; on networks where that is broken, downloads time out.
$env:JAVA_TOOL_OPTIONS = '-Djava.net.preferIPv4Stack=true'

# One-time release key. Phones only accept updates signed with the same key, so keep mobile/keystore safe.
$ks = Join-Path $PSScriptRoot 'keystore'
if (-not (Test-Path (Join-Path $ks 'keystore.properties'))) {
  New-Item -ItemType Directory -Force $ks | Out-Null
  $bytes = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $pw = [Convert]::ToBase64String($bytes) -replace '[^A-Za-z0-9]', ''
  & keytool -genkeypair -v -keystore (Join-Path $ks 'agrivision-release.jks') -alias agrivision -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $pw -keypass $pw -dname 'CN=AgriVision, O=AgriVision, C=IN' | Out-Null
  [IO.File]::WriteAllText((Join-Path $ks 'keystore.properties'),
    "storeFile=agrivision-release.jks`nstorePassword=$pw`nkeyAlias=agrivision`nkeyPassword=$pw`n", (New-Object Text.UTF8Encoding $false))
  Write-Host 'Created release signing key in mobile/keystore (git-ignored). Back this folder up.'
}

npx cap sync android
if ($LASTEXITCODE) { throw 'cap sync failed' }

Push-Location android
try {
  .\gradlew.bat assembleRelease --no-daemon --console=plain
  if ($LASTEXITCODE) { throw 'Gradle build failed' }
} finally { Pop-Location }

$apk = Get-ChildItem 'android\app\build\outputs\apk\release' -Filter '*.apk' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) { throw 'No APK produced' }
foreach ($dir in '..\frontend\public\downloads', '..\frontend\dist\downloads') {
  if ($dir -like '*dist*' -and -not (Test-Path '..\frontend\dist')) { continue }
  New-Item -ItemType Directory -Force $dir | Out-Null
  Copy-Item $apk.FullName (Join-Path $dir 'agrivision.apk') -Force
}
Write-Host ("APK ready: {0} ({1:N1} MB), published at /downloads/agrivision.apk" -f $apk.FullName, ($apk.Length / 1MB))
