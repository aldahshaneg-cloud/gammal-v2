# توقيع CAdES-BES منفصل (detached) لنص المستند المتسلسل، بشهادة التوكن أو بملف PFX للتجربة.
# الاستخدام:
#   sign.ps1 -InputFile canonical.txt -OutFile sig.b64 -Thumbprint <بصمة الشهادة>
#   sign.ps1 -InputFile canonical.txt -OutFile sig.b64 -Pfx test.pfx -PfxPassword 1234   (للتجربة بس)
# بيطلع التوقيع Base64 في OutFile. لو التوكن محتاج PIN هتظهر نافذة ويندوز تطلبه.
param(
  [Parameter(Mandatory = $true)][string]$InputFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [string]$Thumbprint,
  [string]$Pfx,
  [string]$PfxPassword
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security

if ($Pfx) {
  $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($Pfx, $PfxPassword)
} elseif ($Thumbprint) {
  $tp = ($Thumbprint -replace '\s', '').ToUpper()
  $cert = $null
  foreach ($loc in 'CurrentUser', 'LocalMachine') {
    $store = New-Object System.Security.Cryptography.X509Certificates.X509Store('My', $loc)
    $store.Open('ReadOnly')
    $found = $store.Certificates.Find('FindByThumbprint', $tp, $false)
    $store.Close()
    if ($found.Count -gt 0) { $cert = $found[0]; break }
  }
  if (-not $cert) { throw "الشهادة ببصمة $tp مش موجودة في مخزن الشهادات (التوكن مش موصّل؟)" }
} else {
  throw 'لازم Thumbprint أو Pfx'
}
if (-not $cert.HasPrivateKey) { throw 'الشهادة مفيهاش مفتاح خاص (التوكن مش موصّل أو PIN غلط)' }

$data = [System.IO.File]::ReadAllBytes($InputFile)
$ci = New-Object System.Security.Cryptography.Pkcs.ContentInfo(, $data)
$cms = New-Object System.Security.Cryptography.Pkcs.SignedCms($ci, $true)   # $true = detached

$signer = New-Object System.Security.Cryptography.Pkcs.CmsSigner($cert)
$signer.DigestAlgorithm = New-Object System.Security.Cryptography.Oid('2.16.840.1.101.3.4.2.1')   # SHA-256
$signer.IncludeOption = [System.Security.Cryptography.X509Certificates.X509IncludeOption]::EndCertOnly
[void]$signer.SignedAttributes.Add((New-Object System.Security.Cryptography.Pkcs.Pkcs9SigningTime))

# ESS signing-certificate-v2 (إلزامي في CAdES-BES): SEQUENCE{ SEQUENCE{ SEQUENCE{ OCTET STRING(sha256(cert)) } } }
$sha = [System.Security.Cryptography.SHA256]::Create()
$h = $sha.ComputeHash($cert.RawData)
$der = [byte[]](@(0x30, 0x26, 0x30, 0x24, 0x30, 0x22, 0x04, 0x20) + $h)
$oid = New-Object System.Security.Cryptography.Oid('1.2.840.113549.1.9.16.2.47')
[void]$signer.SignedAttributes.Add((New-Object System.Security.Cryptography.AsnEncodedData($oid, $der)))

$cms.ComputeSignature($signer, $false)
[System.IO.File]::WriteAllText($OutFile, [Convert]::ToBase64String($cms.Encode()))
