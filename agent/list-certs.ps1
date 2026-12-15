# بيعرض الشهادات اللي ليها مفتاح خاص (شهادة التوكن لازم تظهر هنا والتوكن موصّل)
Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey } |
  Select-Object Thumbprint, Subject, Issuer, NotAfter | Format-List
