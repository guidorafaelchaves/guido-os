# Guido PC Maintenance 1.1 - Windows 10/11, Windows PowerShell 5.1
# Review before running. Run in an elevated Windows PowerShell.
[CmdletBinding()]
param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Use Windows PowerShell 5.1, nao PowerShell 7.' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Abra o Windows PowerShell como administrador e execute novamente.'
}
if (-not [Environment]::Is64BitProcess -and [Environment]::Is64BitOperatingSystem) {
    throw 'Use o Windows PowerShell de 64 bits.'
}
$root = Join-Path $env:ProgramFiles 'Guido PC Maintenance'
$protocol = 'HKLM:\SOFTWARE\Classes\guido-maintenance'
$desktop = [Environment]::GetFolderPath('Desktop')
$psExe = Join-Path $PSHOME 'powershell.exe'
if ($Uninstall) {
    if (Test-Path $protocol) { Remove-Item -LiteralPath $protocol -Recurse -Force }
    foreach ($name in @('Guido - Manutencao diaria.lnk','Guido - Manutencao profunda.lnk','Guido - Windows Update.lnk')) {
        $p = Join-Path $desktop $name
        if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
    }
    if (Test-Path -LiteralPath $root) {
        foreach ($name in @('Maintenance.ps1','Launch.ps1')) {
            $p = Join-Path $root $name
            if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
        }
    }
    Write-Host 'Integracao removida. Relatorios preservados.'
    return
}
New-Item -ItemType Directory -Path $root -Force | Out-Null
$maintenance = @'
[CmdletBinding()]
param([ValidateSet('daily','deep','update')][string]$Mode = 'daily')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Permissao administrativa necessaria.' }
$mutex = New-Object System.Threading.Mutex($false,'Global\GuidoPCMaintenanceV1')
$owned = $false
$logging = $false
$script:failures = 0
$script:warnings = 0
function Step([string]$Name,[scriptblock]$Action) {
    Write-Host "`n=== $Name ===" -ForegroundColor Cyan
    try { & $Action } catch { $script:failures++; Write-Warning "$Name : $($_.Exception.Message)" }
}
function Alert([string]$Message) {
    $script:warnings++
    Write-Warning $Message
}
function Native([string]$Exe,[string[]]$Arguments,[int[]]$Allowed = @(0)) {
    & $Exe @Arguments
    $code = $LASTEXITCODE
    if ($Allowed -notcontains $code) { throw "$Exe retornou codigo $code. Consulte a saida acima." }
    if ($code -eq 3010) { Alert 'Reinicio necessario para concluir o reparo.' }
}
function FreeGB {
    [math]::Round((Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'").FreeSpace / 1GB,2)
}
function Clear-OldTemp([string]$Path) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Container)) { return }
    $base = Get-Item -LiteralPath $Path -Force
    if ($base.Attributes -band [IO.FileAttributes]::ReparsePoint) { Alert "Pasta redirecionada ignorada: $Path"; return }
    $cutoff = (Get-Date).AddDays(-7)
    $stack = New-Object 'System.Collections.Generic.Stack[string]'
    $stack.Push($base.FullName)
    [long]$bytes = 0
    $removed = 0
    $skipped = 0
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        foreach ($item in Get-ChildItem -LiteralPath $dir -Force -ErrorAction SilentlyContinue) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
            if ($item.PSIsContainer) { $stack.Push($item.FullName); continue }
            if ($item.LastWriteTime -ge $cutoff) { continue }
            try {
                $size = $item.Length
                Remove-Item -LiteralPath $item.FullName -Force -ErrorAction Stop
                $bytes += $size
                $removed++
            } catch { $skipped++ }
        }
    }
    Write-Host "$removed arquivos antigos removidos; $([math]::Round($bytes/1MB,1)) MB; $skipped indisponiveis preservados."
}
try {
    try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
    if (-not $owned) { Write-Warning 'Ja existe uma manutencao em andamento.'; return }
    $logDir = Join-Path $env:LOCALAPPDATA 'GuidoPCMaintenance\Logs'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    $log = Join-Path $logDir ("{0:yyyy-MM-dd_HH-mm-ss}_{1}.txt" -f (Get-Date),$Mode)
    Start-Transcript -Path $log | Out-Null
    $logging = $true
    Write-Host "GUIDO PC MAINTENANCE | $Mode | $(Get-Date)" -ForegroundColor Green
    if ($Mode -eq 'update') {
        Step 'Windows Update - procurar atualizacoes de software' {
            $session = New-Object -ComObject Microsoft.Update.Session
            $session.ClientApplicationID = 'Guido PC Maintenance'
            $searcher = $session.CreateUpdateSearcher()
            $searcher.Online = $true
            $result = $searcher.Search("IsInstalled=0 and IsHidden=0 and Type='Software'")
            if ([int]$result.ResultCode -ne 2) { Alert "Pesquisa retornou codigo $($result.ResultCode); o resultado pode estar incompleto." }
            Write-Host "Atualizacoes disponiveis: $($result.Updates.Count)"
            foreach ($update in $result.Updates) { Write-Host (" - " + $update.Title) }
            $systemInfo = New-Object -ComObject Microsoft.Update.SystemInfo
            if ($systemInfo.RebootRequired) { Alert 'Windows Update indica reinicio pendente.' }
        }
        Write-Host "Concluido: $script:failures etapa(s) com erro; $script:warnings alerta(s)."
        Write-Host "Relatorio: $log"
        Write-Host 'Nenhuma atualizacao foi instalada automaticamente. Revise no Windows Update.'
        Start-Process 'ms-settings:windowsupdate'
        return
    }
    $before = $null
    Step 'Diagnostico inicial' {
        $script:before = FreeGB
        Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,LastBootUpTime,@{N='RAM livre GB';E={[math]::Round($_.FreePhysicalMemory/1MB,2)}} | Format-List
        Get-CimInstance Win32_Processor | Select-Object Name,LoadPercentage | Format-Table
        Get-PhysicalDisk | Select-Object FriendlyName,MediaType,HealthStatus,OperationalStatus | Format-Table
        Write-Host "Espaco livre inicial: $script:before GB"
    }
    if ($Mode -eq 'deep') {
        Step 'Ponto de restauracao (se habilitado)' {
            Checkpoint-Computer -Description 'Guido PC Maintenance' -RestorePointType MODIFY_SETTINGS
        }
    }
    Step 'Limpeza conservadora de temporarios com mais de 7 dias' {
        Clear-OldTemp (Join-Path $env:LOCALAPPDATA 'Temp')
        # Nao limpa a pasta Temp do Windows: evita interferir em instaladores/servicos.
    }
    Step 'Firewall - verificar e ativar se necessario' {
        Get-NetFirewallProfile | Select-Object Name,Enabled | Format-Table
        foreach ($profile in @(Get-NetFirewallProfile | Where-Object { -not $_.Enabled })) {
            Set-NetFirewallProfile -Profile $profile.Name -Enabled True
        }
        if (@(Get-NetFirewallProfile -PolicyStore ActiveStore | Where-Object { -not $_.Enabled }).Count) {
            Alert 'Ha perfis de firewall desativados na politica efetiva. Verifique o Windows Security.'
        }
    }
    $script:defenderActive = $false
    Step 'Microsoft Defender - verificar protecao' {
        $status = Get-MpComputerStatus
        $status | Select-Object AMRunningMode,AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureLastUpdated,QuickScanEndTime,FullScanEndTime | Format-List
        $script:defenderActive = ($status.AMRunningMode -eq 'Normal' -and $status.AntivirusEnabled)
        if (-not $script:defenderActive) {
            Alert 'Defender nao esta ativo como antivirus principal. Verifique o antivirus instalado em Seguranca do Windows.'
        } elseif (-not $status.RealTimeProtectionEnabled) {
            Set-MpPreference -DisableRealtimeMonitoring $false
            if (-not (Get-MpComputerStatus).RealTimeProtectionEnabled) { Alert 'Protecao em tempo real continua desativada.' }
        }
    }
    if ($script:defenderActive) {
        Step 'Atualizar assinaturas de malware' { Update-MpSignature }
        Step 'Verificacao antivirus' {
            $scan = if ($Mode -eq 'deep') { 'FullScan' } else { 'QuickScan' }
            Start-MpScan -ScanType $scan
            Get-MpComputerStatus | Select-Object QuickScanEndTime,FullScanEndTime,AntivirusSignatureLastUpdated | Format-List
            $detections = @(Get-MpThreatDetection | Where-Object { $_.InitialDetectionTime -ge (Get-Date).AddDays(-1) })
            if ($detections.Count) { Alert 'Deteccoes recentes encontradas. Consulte Historico de protecao; nao significa que ainda estejam ativas.'; $detections | Select-Object ThreatID,InitialDetectionTime,ActionSuccess | Format-Table }
            $active = @(Get-MpThreat | Where-Object { $_.IsActive })
            if ($active.Count) { Alert 'Ameacas ativas reportadas. Abra Seguranca do Windows.'; $active | Format-Table ThreatName,SeverityID,IsActive }
        }
    }
    if ($Mode -eq 'deep') {
        Step 'DISM - reparar imagem do Windows' { Native 'dism.exe' @('/Online','/Cleanup-Image','/RestoreHealth') @(0,3010) }
        Step 'SFC - verificar arquivos de sistema' { Native 'sfc.exe' @('/scannow') }
        Step 'DISM - componentes antigos' { Native 'dism.exe' @('/Online','/Cleanup-Image','/StartComponentCleanup') @(0,3010) }
        Step 'CHKDSK - verificacao online' { Native 'chkdsk.exe' @($env:SystemDrive,'/scan') }
        Step 'Otimizar unidade de sistema conforme tipo de midia' { Optimize-Volume -DriveLetter ($env:SystemDrive.TrimEnd(':')) -Verbose }
    }
    Step 'Diagnostico de desempenho e inicializacao (somente leitura)' {
        Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 Name,Id,@{N='RAM MB';E={[math]::Round($_.WorkingSet64/1MB,1)}} | Format-Table
        Get-CimInstance Win32_StartupCommand | Select-Object Name,Location | Format-Table -AutoSize
        Native 'powercfg.exe' @('/getactivescheme')
    }
    Step 'Verificar reinicio pendente e atualizacoes instaladas' {
        $pending = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')
        if ($pending) { Alert 'Windows indica reinicio pendente. Reinicie quando puder.' }
        Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 5 HotFixID,InstalledOn | Format-Table
        Write-Host 'Para procurar novas atualizacoes: Configuracoes > Windows Update.'
    }
    Step 'Resultado de armazenamento' {
        $after = FreeGB
        Write-Host "Espaco livre final: $after GB"
        if ($null -ne $script:before) { Write-Host "Variacao: $([math]::Round($after-$script:before,2)) GB" }
    }
    Write-Host "Concluido: $script:failures etapa(s) com erro; $script:warnings alerta(s)."
    Write-Host "Relatorio: $log"
    Write-Host 'Nenhum reinicio forcado. Revise os avisos acima.'
} finally {
    if ($logging) { Stop-Transcript | Out-Null }
    if ($owned) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
'@
$launcher = @'
param([string]$Uri)
if ($args.Count -ne 0) { exit 2 }
switch -Exact ($Uri) {
    'guido-maintenance://daily/' { $mode = 'daily' }
    'guido-maintenance://daily' { $mode = 'daily' }
    'guido-maintenance://deep/' { $mode = 'deep' }
    'guido-maintenance://deep' { $mode = 'deep' }
    'guido-maintenance://update/' { $mode = 'update' }
    'guido-maintenance://update' { $mode = 'update' }
    default { exit 2 }
}
$script = Join-Path $PSScriptRoot 'Maintenance.ps1'
$ps = Join-Path $PSHOME 'powershell.exe'
# Only a fixed, locally installed script and an allowlisted mode can be launched.
# UAC is intentionally required; no automatic elevation bypass.
Start-Process -FilePath $ps -Verb RunAs -ArgumentList ('-NoProfile -NoExit -ExecutionPolicy RemoteSigned -File "{0}" -Mode {1}' -f $script,$mode)
'@
Set-Content -LiteralPath (Join-Path $root 'Maintenance.ps1') -Value $maintenance -Encoding UTF8
Set-Content -LiteralPath (Join-Path $root 'Launch.ps1') -Value $launcher -Encoding UTF8
foreach ($key in @($protocol,"$protocol\shell","$protocol\shell\open","$protocol\shell\open\command")) {
    New-Item -Path $key -Force | Out-Null
}
Set-Item -LiteralPath $protocol -Value 'URL:Guido PC Maintenance'
New-ItemProperty -LiteralPath $protocol -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
$launchPath = Join-Path $root 'Launch.ps1'
$command = '"{0}" -NoProfile -ExecutionPolicy RemoteSigned -File "{1}" "%1"' -f $psExe,$launchPath
Set-Item -LiteralPath "$protocol\shell\open\command" -Value $command
$ws = New-Object -ComObject WScript.Shell
foreach ($entry in @(@{Name='Guido - Manutencao diaria';Mode='daily'},@{Name='Guido - Manutencao profunda';Mode='deep'},@{Name='Guido - Windows Update';Mode='update'})) {
    $shortcut = $ws.CreateShortcut((Join-Path $desktop ($entry.Name+'.lnk')))
    $shortcut.TargetPath = $psExe
    $shortcut.Arguments = '-NoProfile -ExecutionPolicy RemoteSigned -File "{0}" "guido-maintenance://{1}/"' -f $launchPath,$entry.Mode
    $shortcut.WorkingDirectory = $root
    $shortcut.Save()
}
Write-Host 'Instalacao concluida. Abra o Guido Command Center e clique no modo desejado.' -ForegroundColor Green
Write-Host 'O navegador pode pedir permissao para abrir o aplicativo; o Windows solicitara UAC.'
Write-Host 'Atalhos tambem foram criados na area de trabalho. Nenhuma manutencao foi iniciada.'
