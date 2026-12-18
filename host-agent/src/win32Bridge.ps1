Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential)]
public struct OBP { public int X; public int Y; }
[StructLayout(LayoutKind.Sequential)]
public struct OB_MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
[StructLayout(LayoutKind.Sequential)]
public struct OB_KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
[StructLayout(LayoutKind.Sequential)]
public struct OB_HARDWAREINPUT { public uint uMsg; public ushort wParamL; public ushort wParamH; }
[StructLayout(LayoutKind.Explicit)]
public struct OB_INPUTUNION {
  [FieldOffset(0)] public OB_MOUSEINPUT mi;
  [FieldOffset(0)] public OB_KEYBDINPUT ki;
  [FieldOffset(0)] public OB_HARDWAREINPUT hi;
}
[StructLayout(LayoutKind.Sequential)]
public struct OB_INPUT { public uint type; public OB_INPUTUNION u; }

public class OmniWin32 {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out OBP lpPoint);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint nInputs, OB_INPUT[] pInputs, int cbSize);
  [DllImport("user32.dll")] public static extern bool LockWorkStation();

  public const uint MOUSEEVENTF_MOVE = 0x0001;
  public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  public const uint MOUSEEVENTF_LEFTUP = 0x0004;
  public const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
  public const uint MOUSEEVENTF_RIGHTUP = 0x0010;
  public const uint MOUSEEVENTF_WHEEL = 0x0800;
  public const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
  public const uint KEYEVENTF_KEYUP = 0x0002;

  public static void TapKey(byte vk, bool extended) {
    uint ext = extended ? KEYEVENTF_EXTENDEDKEY : 0;
    keybd_event(vk, 0, ext, UIntPtr.Zero);
    keybd_event(vk, 0, ext | KEYEVENTF_KEYUP, UIntPtr.Zero);
  }

  public static void TapCombo(byte modVk, byte keyVk, bool extended) {
    uint ext = extended ? KEYEVENTF_EXTENDEDKEY : 0;
    keybd_event(modVk, 0, 0, UIntPtr.Zero);
    keybd_event(keyVk, 0, ext, UIntPtr.Zero);
    keybd_event(keyVk, 0, ext | KEYEVENTF_KEYUP, UIntPtr.Zero);
    keybd_event(modVk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
  }

  public static void SendText(string s) {
    if (string.IsNullOrEmpty(s)) return;
    int sz = Marshal.SizeOf(typeof(OB_INPUT));
    foreach (char ch in s) {
      if (ch == (char)13) continue;
      if (ch == (char)10) { TapKey(0x0D, false); continue; }
      OB_INPUT[] arr = new OB_INPUT[2];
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

[OmniWin32]::SetProcessDPIAware() | Out-Null
$w = [OmniWin32]::GetSystemMetrics(0)
$h = [OmniWin32]::GetSystemMetrics(1)
$probe = New-Object OBP
$interactive = [OmniWin32]::GetCursorPos([ref]$probe)
[Console]::Out.WriteLine("READY $w $h $interactive")
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $parts = $line.Trim().Split(' ')
  if ($parts.Length -eq 0 -or $parts[0] -eq '') { continue }
  $cmd = $parts[0]

  switch ($cmd) {
    'M' {
      $dx = [int]$parts[1]
      $dy = [int]$parts[2]
      [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_MOVE, $dx, $dy, 0, [UIntPtr]::Zero)
    }
    'D' {
      if ($parts[1] -eq 'down') {
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
      } else {
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
      }
    }
    'C' {
      $btn = $parts[1]
      if ($btn -eq 'right') {
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, [UIntPtr]::Zero)
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_RIGHTUP, 0, 0, 0, [UIntPtr]::Zero)
      } elseif ($btn -eq 'double') {
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 35
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
      } else {
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
        [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
      }
    }
    'S' {
      $delta = [int]$parts[1] * 30
      [OmniWin32]::mouse_event([OmniWin32]::MOUSEEVENTF_WHEEL, 0, 0, $delta, [UIntPtr]::Zero)
    }
    'T' {
      if ($parts.Length -ge 2) {
        try {
          $txt = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[1]))
          [OmniWin32]::SendText($txt)
        } catch {}
      }
    }
    'P' {
      $k = $parts[1]
      switch ($k) {
        'enter'        { [OmniWin32]::TapKey(0x0D, $false) }
        'backspace'    { [OmniWin32]::TapKey(0x08, $false) }
        'tab'          { [OmniWin32]::TapKey(0x09, $false) }
        'esc'          { [OmniWin32]::TapKey(0x1B, $false) }
        'space'        { [OmniWin32]::TapKey(0x20, $false) }
        'left'         { [OmniWin32]::TapKey(0x25, $true) }
        'up'           { [OmniWin32]::TapKey(0x26, $true) }
        'right'        { [OmniWin32]::TapKey(0x27, $true) }
        'down'         { [OmniWin32]::TapKey(0x28, $true) }
        'select_all'   { [OmniWin32]::TapCombo(0x11, 0x41, $false) }
        'copy'         { [OmniWin32]::TapCombo(0x11, 0x43, $false) }
        'paste'        { [OmniWin32]::TapCombo(0x11, 0x56, $false) }
        'new_tab'      { [OmniWin32]::TapCombo(0x11, 0x54, $false) }
        'switch_app'   { [OmniWin32]::TapCombo(0x12, 0x09, $false) }
        'show_desktop' { [OmniWin32]::TapCombo(0x5B, 0x44, $false) }
      }
    }
    'K' {
      $act = $parts[1]
      switch ($act) {
        'lock'       { [OmniWin32]::LockWorkStation() | Out-Null }
        'slide_next' { [OmniWin32]::TapKey(0x27, $true) }
        'slide_prev' { [OmniWin32]::TapKey(0x25, $true) }
        'slide_start'{ [OmniWin32]::TapKey(0x74, $false) }
        'slide_exit' { [OmniWin32]::TapKey(0x1B, $false) }
        'vol_up'     { [OmniWin32]::TapKey(0xAF, $true) }
        'vol_down'   { [OmniWin32]::TapKey(0xAE, $true) }
        'vol_mute'   { [OmniWin32]::TapKey(0xAD, $true) }
        'play_pause' { [OmniWin32]::TapKey(0xB3, $true) }
      }
    }
  }
}
