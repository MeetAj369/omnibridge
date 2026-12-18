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
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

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
  [DllImport("kernel32.dll")] public static extern bool GetSystemTimes(out long idle, out long kernel, out long user);

  private static long _prevIdle = 0;
  private static long _prevTotal = 0;

  public static int GetCpuPercent() {
    long idle, kernel, user;
    if (!GetSystemTimes(out idle, out kernel, out user)) return 0;
    long total = kernel + user;
    if (_prevTotal == 0) {
      _prevIdle = idle;
      _prevTotal = total;
      return 0;
    }
    long dIdle = idle - _prevIdle;
    long dTotal = total - _prevTotal;
    _prevIdle = idle;
    _prevTotal = total;
    if (dTotal <= 0) return 0;
    int pct = (int)Math.Round((1.0 - ((double)dIdle / dTotal)) * 100.0);
    return Math.Max(0, Math.Min(100, pct));
  }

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

  public static ConcurrentQueue<string> LocalQueue = new ConcurrentQueue<string>();

  public static bool TryDequeue(out string msg) {
    return LocalQueue.TryDequeue(out msg);
  }

  public static void StartLocalBridge(int port) {
    Thread serverThread = new Thread(() => {
      try {
        TcpListener listener = new TcpListener(IPAddress.Loopback, port);
        listener.Start();
        while (true) {
          TcpClient client = listener.AcceptTcpClient();
          Thread t = new Thread(() => HandleWsClient(client));
          t.IsBackground = true;
          t.Start();
        }
      } catch {}
    });
    serverThread.IsBackground = true;
    serverThread.Start();
  }

  private static void HandleWsClient(TcpClient client) {
    try {
      NetworkStream stream = client.GetStream();
      byte[] hdrBuf = new byte[4096];
      int n = stream.Read(hdrBuf, 0, hdrBuf.Length);
      if (n <= 0) { client.Close(); return; }
      string req = Encoding.UTF8.GetString(hdrBuf, 0, n);
      Match keyMatch = Regex.Match(req, @"Sec-WebSocket-Key:\\s*(.+)", RegexOptions.IgnoreCase);
      if (!keyMatch.Success) { client.Close(); return; }
      string key = keyMatch.Groups[1].Value.Trim();
      byte[] hash = SHA1.Create().ComputeHash(Encoding.UTF8.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"));
      string accept = Convert.ToBase64String(hash);
      string resp = "HTTP/1.1 101 Switching Protocols" + (char)13 + (char)10 +
                    "Connection: Upgrade" + (char)13 + (char)10 +
                    "Upgrade: websocket" + (char)13 + (char)10 +
                    "Sec-WebSocket-Accept: " + accept + (char)13 + (char)10 + (char)13 + (char)10;
      byte[] respBytes = Encoding.UTF8.GetBytes(resp);
      stream.Write(respBytes, 0, respBytes.Length);

      while (client.Connected) {
        int b1 = stream.ReadByte();
        int b2 = stream.ReadByte();
        if (b1 < 0 || b2 < 0) break;
        int opcode = b1 & 0x0F;
        if (opcode == 8) break;
        bool masked = (b2 & 0x80) != 0;
        long len = b2 & 0x7F;
        if (len == 126) {
          byte[] lb = new byte[2];
          if (!ReadExact(stream, lb, 2)) break;
          len = (lb[0] << 8) | lb[1];
        } else if (len == 127) {
          byte[] lb = new byte[8];
          if (!ReadExact(stream, lb, 8)) break;
          len = 0;
        }
        if (len < 0 || len > 65536) break;
        byte[] mask = new byte[4];
        if (masked && !ReadExact(stream, mask, 4)) break;
        byte[] payload = new byte[len];
        if (len > 0 && !ReadExact(stream, payload, (int)len)) break;
        if (masked) {
          for (int i = 0; i < payload.Length; i++) payload[i] = (byte)(payload[i] ^ mask[i % 4]);
        }
        if (opcode == 1) {
          LocalQueue.Enqueue(Encoding.UTF8.GetString(payload));
        }
      }
    } catch {} finally {
      try { client.Close(); } catch {}
    }
  }

  private static bool ReadExact(Stream s, byte[] buf, int count) {
    int offset = 0;
    while (offset < count) {
      int r = s.Read(buf, offset, count - offset);
      if (r <= 0) return false;
      offset += r;
    }
    return true;
  }
}
"@

[OmniRemoteWin32]::SetProcessDPIAware() | Out-Null
[OmniRemoteWin32]::StartLocalBridge(5179)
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
$script:lastHeavyPoll = (Get-Date).AddMinutes(-5)
$script:compInfo = New-Object Microsoft.VisualBasic.Devices.ComputerInfo
$null = [OmniRemoteWin32]::GetCpuPercent()
try {
  $cpuObj = Get-CimInstance Win32_Processor | Select-Object -First 1
  if ($cpuObj.Name) { $script:cpuModel = ($cpuObj.Name -replace '\\s+', ' ').Trim() }
} catch {}

function Get-QuickTelemetry($allowSlowQuery) {
  $totalGb = [Math]::Round($script:compInfo.TotalPhysicalMemory / 1GB, 1)
  $freeGb = [Math]::Round($script:compInfo.AvailablePhysicalMemory / 1GB, 1)
  $usedGb = [Math]::Round($totalGb - $freeGb, 1)
  $memPct = if ($totalGb -gt 0) { [Math]::Round(($usedGb / $totalGb) * 100) } else { 0 }
  $cpuLoad = [OmniRemoteWin32]::GetCpuPercent()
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
    cpuLoad = $cpuLoad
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

function Invoke-OmniPacket($msgStr) {
  try {
    $msg = $msgStr | ConvertFrom-Json
    if ($msg.type -eq 'registered') {
      Write-Host "[Connected] Paired to room ${safeCode} ($($sw)x$($sh)). Ready for control!" -ForegroundColor Green
      return
    } elseif ($msg.type -eq 'error') {
      Write-Host "[Notice] $($msg.message)" -ForegroundColor Yellow
      if ($msg.message -like '*Replaced*') { $script:replaced = $true }
      return
    }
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
            'show_desktop' { [OmniRemoteWin32]::TapCombo(0x5B, 0x44, $false) }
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
}

while ($true) {
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ws.Options.KeepAliveInterval = [TimeSpan]::FromSeconds(15)
  $script:replaced = $false
  try {
    $ws.ConnectAsync($wsUri, [System.Threading.CancellationToken]::None).Wait()
    $tele = Get-QuickTelemetry $true
    Send-WsJson $ws @{ type = 'register'; code = '${safeCode}'; name = $hostName; os = 'Windows'; telemetry = $tele }

    $buf = New-Object byte[] 65536
    $lastTele = Get-Date
    $lastMsgAt = (Get-Date).AddSeconds(-5)
    $recvTask = $ws.ReceiveAsync((New-Object System.ArraySegment[byte]($buf, 0, $buf.Length)), [System.Threading.CancellationToken]::None)

    while ($ws.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
      $localMsg = $null
      while ([OmniRemoteWin32]::TryDequeue([ref]$localMsg)) {
        $lastMsgAt = Get-Date
        Invoke-OmniPacket $localMsg
      }

      if ($recvTask.Wait(12)) {
        while ($recvTask.IsCompleted) {
          $res = $recvTask.Result
          if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { break }
          $lastMsgAt = Get-Date
          $msgStr = [System.Text.Encoding]::UTF8.GetString($buf, 0, $res.Count)
          Invoke-OmniPacket $msgStr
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
    if (-not $script:replaced) {
      Write-Host "[Retrying] Connection interrupted, reconnecting in 3s..." -ForegroundColor Yellow
    }
  } finally {
    $ws.Dispose()
  }
  if ($script:replaced) {
    Write-Host "A newer helper window took over this room. You can close this window." -ForegroundColor Gray
    break
  }
  Start-Sleep -Seconds 3
}
`;

  const marker = '::OMNIBRIDGE_PS1::';
  const normalizedPs = psScript.replace(/\r?\n/g, '\r\n');

  // Keep cmd.exe command line under ~400 chars (cmd.exe enforces an 8,191-char limit).
  // PowerShell reads the payload from the .cmd file itself into %TEMP% and runs -File cleanly.
  const batHeader = [
    '@echo off',
    `title OmniBridge Helper - Room ${safeCode}`,
    'set "OMNI_SELF=%~f0"',
    `powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -Command "$raw=[IO.File]::ReadAllText($env:OMNI_SELF,[Text.Encoding]::UTF8);$tag='::'+'OMNIBRIDGE_PS1::';$idx=$raw.IndexOf($tag);if($idx -lt 0){throw 'Helper payload missing'};$tmp=Join-Path $env:TEMP ('OmniBridge-Helper-${safeCode}.ps1');[IO.File]::WriteAllText($tmp,$raw.Substring($idx+$tag.Length),[Text.Encoding]::UTF8);& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File $tmp"`,
    'echo.',
    'pause',
    'exit /b %errorlevel%',
    marker
  ].join('\r\n');

  return `${batHeader}\r\n${normalizedPs}\r\n`;
}
