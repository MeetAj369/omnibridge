/**
 * Generates a self-contained Windows .cmd launcher (zero Node.js required)
 * that pairs strictly to a single 6-digit room code over /agent-ws.
 */
export function buildWindowsHelperCmd({ wsUrl, roomCode }) {
  const safeCode = String(roomCode || '').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
  const fullWsUrl = `${wsUrl.replace(/\/+$/, '')}/agent-ws?code=${safeCode}`;

  const psScript = `$ErrorActionPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential)]
public struct OR_MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
[StructLayout(LayoutKind.Sequential)]
public struct OR_KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
[StructLayout(LayoutKind.Sequential)]
public struct OR_HARDWAREINPUT { public uint uMsg; public ushort wParamL; public ushort wParamH; }
[StructLayout(LayoutKind.Explicit)]
public struct OR_INPUTUNION {
  [FieldOffset(0)] public OR_MOUSEINPUT mi;
  [FieldOffset(0)] public OR_KEYBDINPUT ki;
  [FieldOffset(0)] public OR_HARDWAREINPUT hi;
}
[StructLayout(LayoutKind.Sequential)]
public struct OR_INPUT { public uint type; public OR_INPUTUNION u; }

public class OmniRemoteWin32 {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint nInputs, OR_INPUT[] pInputs, int cbSize);
  [DllImport("user32.dll")] public static extern bool LockWorkStation();

  public const uint MOVE = 0x0001;
  public const uint LEFTDOWN = 0x0002;
  public const uint LEFTUP = 0x0004;
  public const uint RIGHTDOWN = 0x0008;
  public const uint RIGHTUP = 0x0010;
  public const uint WHEEL = 0x0800;
  public const uint EXT = 0x0001;
  public const uint KEYUP = 0x0002;

  public static void TapKey(byte vk, bool ext) {
    uint f = ext ? EXT : 0;
    keybd_event(vk, 0, f, UIntPtr.Zero);
    keybd_event(vk, 0, f | KEYUP, UIntPtr.Zero);
  }

  public static void TapCombo(byte modVk, byte keyVk, bool ext) {
    uint f = ext ? EXT : 0;
    keybd_event(modVk, 0, 0, UIntPtr.Zero);
    keybd_event(keyVk, 0, f, UIntPtr.Zero);
    keybd_event(keyVk, 0, f | KEYUP, UIntPtr.Zero);
    keybd_event(modVk, 0, KEYUP, UIntPtr.Zero);
  }

  public static void SendText(string s) {
    if (string.IsNullOrEmpty(s)) return;
    int sz = Marshal.SizeOf(typeof(OR_INPUT));
    foreach (char ch in s) {
      if (ch == (char)13) continue;
      if (ch == (char)10) { TapKey(0x0D, false); continue; }
      OR_INPUT[] arr = new OR_INPUT[2];
      arr[0].type = 1;
      arr[0].u.ki.wScan = (ushort)ch;
      arr[0].u.ki.dwFlags = 0x0004;
      arr[1].type = 1;
      arr[1].u.ki.wScan = (ushort)ch;
      arr[1].u.ki.dwFlags = 0x0004 | 0x0002;
      SendInput(2, arr, sz);
    }
  }
}
"@

[OmniRemoteWin32]::SetProcessDPIAware() | Out-Null
$sw = [OmniRemoteWin32]::GetSystemMetrics(0)
$sh = [OmniRemoteWin32]::GetSystemMetrics(1)
$hostName = $env:COMPUTERNAME
$wsUri = [Uri]"${fullWsUrl}"

function Send-WsJson($ws, $obj) {
  $json = ($obj | ConvertTo-Json -Compress)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $seg = New-Object System.ArraySegment[byte]($bytes, 0, $bytes.Length)
  $ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [System.Threading.CancellationToken]::None).Wait()
}

$script:cpuModel = 'Windows CPU'
$script:lastBatPct = $null
$script:lastBatChg = $false
$script:lastCpuLoad = 0
$script:lastHeavyPoll = (Get-Date).AddMinutes(-5)
$script:compInfo = New-Object Microsoft.VisualBasic.Devices.ComputerInfo
$script:cpuCounter = $null
try {
  $cpuObj = Get-CimInstance Win32_Processor | Select-Object -First 1
  if ($cpuObj.Name) { $script:cpuModel = ($cpuObj.Name -replace '\\s+', ' ').Trim() }
  $script:cpuCounter = New-Object System.Diagnostics.PerformanceCounter('Processor', '% Processor Time', '_Total')
  $null = $script:cpuCounter.NextValue()
} catch {}

function Get-QuickTelemetry($allowSlowQuery) {
  $totalGb = [Math]::Round($script:compInfo.TotalPhysicalMemory / 1GB, 1)
  $freeGb = [Math]::Round($script:compInfo.AvailablePhysicalMemory / 1GB, 1)
  $usedGb = [Math]::Round($totalGb - $freeGb, 1)
  $memPct = if ($totalGb -gt 0) { [Math]::Round(($usedGb / $totalGb) * 100) } else { 0 }
  if ($script:cpuCounter) {
    try { $script:lastCpuLoad = [Math]::Round($script:cpuCounter.NextValue()) } catch {}
  }
  if ($allowSlowQuery -and (((Get-Date) - $script:lastHeavyPoll).TotalSeconds -ge 30)) {
    $script:lastHeavyPoll = Get-Date
    try {
      $bat = Get-CimInstance Win32_Battery | Select-Object -First 1
      if ($bat) {
        $script:lastBatPct = [int]$bat.EstimatedChargeRemaining
        $script:lastBatChg = ($bat.BatteryStatus -eq 2)
      }
    } catch {}
  }
  return @{
    hostname = $hostName
    platform = 'win32'
    cpuModel = $script:cpuModel
    cpuLoad = $script:lastCpuLoad
    memPercent = $memPct
    memUsedGb = "$usedGb"
    memTotalGb = "$totalGb"
    batteryPercent = $script:lastBatPct
    isCharging = $script:lastBatChg
    screen = "$($sw)x$($sh)"
    interactiveDesktop = $true
  }
}

Write-Host ""
Write-Host "==================================================" -ForegroundColor DarkYellow
Write-Host "  OmniBridge Helper | Room: ${safeCode}" -ForegroundColor Yellow
Write-Host "  Target: ${fullWsUrl}"
Write-Host "  Keep this window open to control $hostName"
Write-Host "==================================================" -ForegroundColor DarkYellow

while ($true) {
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  try {
    $ws.ConnectAsync($wsUri, [System.Threading.CancellationToken]::None).Wait()
    Write-Host "[Connected] Paired to room ${safeCode} ($($sw)x$($sh)). Ready for control!" -ForegroundColor Green
    $tele = Get-QuickTelemetry $true
    Send-WsJson $ws @{ type = 'register'; code = '${safeCode}'; name = $hostName; os = 'Windows'; telemetry = $tele }

    $buf = New-Object byte[] 65536
    $lastTele = Get-Date
    $lastMsgAt = (Get-Date).AddSeconds(-5)
    $recvTask = $ws.ReceiveAsync((New-Object System.ArraySegment[byte]($buf, 0, $buf.Length)), [System.Threading.CancellationToken]::None)

    while ($ws.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
      if ($recvTask.Wait(20)) {
        while ($recvTask.IsCompleted) {
          $res = $recvTask.Result
          if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { break }
          $lastMsgAt = Get-Date
          $msgStr = [System.Text.Encoding]::UTF8.GetString($buf, 0, $res.Count)
        try {
          $msg = $msgStr | ConvertFrom-Json
          switch ($msg.t) {
            'm' {
              [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::MOVE, [int]$msg.dx, [int]$msg.dy, 0, [UIntPtr]::Zero)
            }
            'c' {
              if ($msg.b -eq 'right') {
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::RIGHTDOWN, 0, 0, 0, [UIntPtr]::Zero)
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::RIGHTUP, 0, 0, 0, [UIntPtr]::Zero)
              } elseif ($msg.b -eq 'double') {
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
                Start-Sleep -Milliseconds 35
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
              } else {
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
              }
            }
            'd' {
              if ($msg.state -eq 'down') {
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
              } else {
                [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
              }
            }
            's' {
              $delta = [int]$msg.dy * 18
              [OmniRemoteWin32]::mouse_event([OmniRemoteWin32]::WHEEL, 0, 0, $delta, [UIntPtr]::Zero)
            }
            'k' {
              if ($msg.key) {
                switch ($msg.key) {
                  'enter'        { [OmniRemoteWin32]::TapKey(0x0D, $false) }
                  'backspace'    { [OmniRemoteWin32]::TapKey(0x08, $false) }
                  'tab'          { [OmniRemoteWin32]::TapKey(0x09, $false) }
                  'esc'          { [OmniRemoteWin32]::TapKey(0x1B, $false) }
                  'space'        { [OmniRemoteWin32]::TapKey(0x20, $false) }
                  'left'         { [OmniRemoteWin32]::TapKey(0x25, $true) }
                  'up'           { [OmniRemoteWin32]::TapKey(0x26, $true) }
                  'right'        { [OmniRemoteWin32]::TapKey(0x27, $true) }
                  'down'         { [OmniRemoteWin32]::TapKey(0x28, $true) }
                  'select_all'   { [OmniRemoteWin32]::TapCombo(0x11, 0x41, $false) }
                  'copy'         { [OmniRemoteWin32]::TapCombo(0x11, 0x43, $false) }
                  'paste'        { [OmniRemoteWin32]::TapCombo(0x11, 0x56, $false) }
                  'new_tab'      { [OmniRemoteWin32]::TapCombo(0x11, 0x54, $false) }
                  'switch_app'   { [OmniRemoteWin32]::TapCombo(0x12, 0x09, $false) }
                  'show_desktop' { [OmniRemoteWin32]::TapCombo(0x5B, 0x44, $true) }
                }
              }
              if ($msg.text) {
                [OmniRemoteWin32]::SendText([string]$msg.text)
              }
            }
            'a' {
              switch ($msg.action) {
                'lock'       { [OmniRemoteWin32]::LockWorkStation() | Out-Null }
                'slide_next' { [OmniRemoteWin32]::TapKey(0x27, $true) }
                'slide_prev' { [OmniRemoteWin32]::TapKey(0x25, $true) }
                'slide_start'{ [OmniRemoteWin32]::TapKey(0x74, $false) }
                'slide_exit' { [OmniRemoteWin32]::TapKey(0x1B, $false) }
                'vol_up'     { [OmniRemoteWin32]::TapKey(0xAF, $true) }
                'vol_down'   { [OmniRemoteWin32]::TapKey(0xAE, $true) }
                'vol_mute'   { [OmniRemoteWin32]::TapKey(0xAD, $true) }
                'play_pause' { [OmniRemoteWin32]::TapKey(0xB3, $true) }
              }
            }
            'clip' {
              if ($msg.text) { [System.Windows.Forms.Clipboard]::SetText([string]$msg.text) }
            }
          }
        } catch {}
          $recvTask = $ws.ReceiveAsync((New-Object System.ArraySegment[byte]($buf, 0, $buf.Length)), [System.Threading.CancellationToken]::None)
          if ($ws.State -ne [System.Net.WebSockets.WebSocketState]::Open) { break }
        }
        if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { break }
      }

      $idleMs = ((Get-Date) - $lastMsgAt).TotalMilliseconds
      if ((((Get-Date) - $lastTele).TotalSeconds -ge 6) -and ($idleMs -gt 450)) {
        $lastTele = Get-Date
        Send-WsJson $ws @{ type = 'telemetry'; telemetry = (Get-QuickTelemetry $true) }
      }
    }
  } catch {
    Write-Host "[Retrying] Connection interrupted, reconnecting in 3s..." -ForegroundColor Yellow
  } finally {
    $ws.Dispose()
  }
  Start-Sleep -Seconds 3
}
`;

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');

  return `@echo off\r\ntitle OmniBridge Helper - Room ${safeCode}\r\npowershell.exe -NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand ${encoded}\r\npause\r\n`;
}
