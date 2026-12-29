# Uses Windows PowerShell 5.1 for the Windows Runtime OCR and PDF APIs.
param([switch]$Pdf)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]

function Wait-WindowsTask($Operation, [type]$ResultType) {
    $methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1
    }
    if ($ResultType) {
        $method = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1' }
        $method = $method.MakeGenericMethod($ResultType)
    } else {
        $method = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' }
    }
    $task = $method.Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (!$engine) { exit 3 }
$stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
[Console]::OpenStandardInput().CopyTo([System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($stream))
$stream.Seek(0)
if ($Pdf) {
    $document = Wait-WindowsTask ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($stream)) ([Windows.Data.Pdf.PdfDocument])
    $page = $document.GetPage(0)
    $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
    $options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
    $ratio = 2400 / [Math]::Max($page.Size.Width, $page.Size.Height)
    $options.DestinationWidth = [uint32]($page.Size.Width * $ratio)
    $options.DestinationHeight = [uint32]($page.Size.Height * $ratio)
    $null = Wait-WindowsTask ($page.RenderToStreamAsync($stream, $options))
    $page.Dispose()
    $stream.Seek(0)
}
$decoder = Wait-WindowsTask ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
if ($decoder.PixelWidth * [double]$decoder.PixelHeight -gt 30000000) { exit 4 }
$transform = [Windows.Graphics.Imaging.BitmapTransform]::new()
$ratio = [Math]::Min(1.0, 3200.0 / [Math]::Max($decoder.PixelWidth, $decoder.PixelHeight))
$transform.ScaledWidth = [uint32]($decoder.PixelWidth * $ratio)
$transform.ScaledHeight = [uint32]($decoder.PixelHeight * $ratio)
$operation = $decoder.GetSoftwareBitmapAsync(
    [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied,
    $transform, [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation,
    [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)
$bitmap = Wait-WindowsTask $operation ([Windows.Graphics.Imaging.SoftwareBitmap])
$result = Wait-WindowsTask ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
foreach ($line in $result.Lines) { [Console]::WriteLine($line.Text) }
