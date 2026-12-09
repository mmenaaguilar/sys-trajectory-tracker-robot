param([string]$Carpeta, [int]$Puerto = 8090)
# Servidor estatico sin cache, equivalente a servidor.py (solo 127.0.0.1).
$Carpeta = (Resolve-Path $Carpeta).Path
$tipos = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.stl'='application/octet-stream';
  '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.ico'='image/x-icon'; '.txt'='text/plain; charset=utf-8' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://127.0.0.1:$Puerto/")
$l.Prefixes.Add("http://localhost:$Puerto/")
$l.Start()
Write-Output "Estacion de programacion en http://localhost:$Puerto"
while ($l.IsListening) {
  $ctx = $l.GetContext()
  $res = $ctx.Response
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($rel -eq '') { $rel = 'index.html' }
    $ruta = [IO.Path]::GetFullPath((Join-Path $Carpeta $rel))
    if (-not $ruta.StartsWith($Carpeta, [StringComparison]::OrdinalIgnoreCase)) { $res.StatusCode = 403 }
    elseif (Test-Path $ruta -PathType Container) { $ruta = Join-Path $ruta 'index.html' }
    if ($res.StatusCode -ne 403) {
      if (Test-Path $ruta -PathType Leaf) {
        $bytes = [IO.File]::ReadAllBytes($ruta)
        $ext = [IO.Path]::GetExtension($ruta).ToLower()
        $res.ContentType = $(if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { 'application/octet-stream' })
        $res.Headers.Add('Cache-Control', 'no-store')
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
      } else { $res.StatusCode = 404 }
    }
    Write-Output "$($res.StatusCode) $($ctx.Request.Url.AbsolutePath)"
  } catch { Write-Output "error: $_" } finally { $res.Close() }
}
