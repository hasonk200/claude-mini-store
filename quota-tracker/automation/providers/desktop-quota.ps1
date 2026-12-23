[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('app','chrome')][string]$Mode,
  [string]$ProcessName = '',
  [string]$ExePathPattern = '',
  [string]$BrowserName = 'chrome',
  [string]$UrlPart = '',
  [string]$TabTitle = '',
  [string[]]$InvokeButtons = @(),
  [string]$ScopeRegex = '',
  [int]$ScopeMax = 40,
  [int]$MaxLines = 400,
  [switch]$OpenUrlIfMissing,
  [switch]$IncludeInteractiveLabels,
  [switch]$ClosePopupAfter,
  [switch]$PrivateSliceOnly
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class UiaWin32 {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
  [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public InputUnion U; }
  [StructLayout(LayoutKind.Explicit)] public struct InputUnion {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
  }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  public static void WakeUia(IntPtr h) {
    IntPtr res;
    SendMessageTimeout(h, 0x3D, IntPtr.Zero, new IntPtr(-4), 2, 1200, out res);
    EnumChildWindows(h, (ch, l) => { SendMessageTimeout(ch, 0x3D, IntPtr.Zero, new IntPtr(-4), 2, 1200, out res); return true; }, IntPtr.Zero);
  }
  public static List<IntPtr> FindTop(string cls, HashSet<uint> pids) {
    var res = new List<IntPtr>();
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pids == null || pids.Contains(pid)) {
        var sb = new StringBuilder(256); GetClassName(h, sb, 256);
        if (sb.ToString() == cls) res.Add(h);
      }
      return true;
    }, IntPtr.Zero);
    return res;
  }
  public static void FocusForce(IntPtr h) {
    ShowWindow(h, 5);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    BringWindowToTop(h);
    SetForegroundWindow(h);
  }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X,Y; }
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flag);
  public static bool RealClick(IntPtr expected,int x, int y) {
    POINT original, point = new POINT { X=x,Y=y }; GetCursorPos(out original);
    if(GetAncestor(WindowFromPoint(point),2)!=expected || GetForegroundWindow()!=expected) return false;
    SetCursorPos(x, y);
    System.Threading.Thread.Sleep(120);
    INPUT[] a = new INPUT[2];
    a[0].type = 0; a[0].U.mi.dwFlags = 0x0002;
    a[1].type = 0; a[1].U.mi.dwFlags = 0x0004;
    POINT current;GetCursorPos(out current);
    if(current.X!=x || current.Y!=y || GetForegroundWindow()!=expected || GetAncestor(WindowFromPoint(point),2)!=expected) return false;
    uint sent=SendInput(2, a, Marshal.SizeOf(typeof(INPUT)));
    GetCursorPos(out current);if(current.X==x && current.Y==y)SetCursorPos(original.X,original.Y);
    return sent==2;
  }
  public static void PressEsc() {
    keybd_event(0x1B, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(40);
    keybd_event(0x1B, 0, 2, UIntPtr.Zero);
  }
}
"@
[UiaWin32]::SetProcessDPIAware() | Out-Null
$A = [System.Windows.Automation.AutomationElement]

# Read only from the intended usage heading. Never return arbitrary window text.
function Get-Texts($el,[int]$max=40,[bool]$withInteractive=$false) {
  $labels = if ($Mode -eq 'chrome') { @('用量上限','目前使用量','Usage limits','Current usage') }
            elseif ($ProcessName -eq 'Claude') { @('您的使用量','您的方案','Your usage','Your plan') }
            else { @('免費方案','Free plan') }
  $anchor=$null
  foreach ($label in $labels) {
    $cond=New-Object System.Windows.Automation.PropertyCondition($A::NameProperty,$label)
    foreach ($e in $el.FindAll([System.Windows.Automation.TreeScope]::Descendants,$cond)) {
      if (!$e.Current.IsOffscreen -and !$e.Current.IsPassword) { $anchor=$e;break }
    }
    if ($anchor) {break}
  }
  if (!$anchor) {return ,@()}
  $out=New-Object System.Collections.Generic.List[string]
  $walker=[System.Windows.Automation.TreeWalker]::ControlViewWalker
  $rootId=($el.GetRuntimeId() -join ',');$p=$anchor
  for($i=0;$p -and $i -lt 120 -and $out.Count -lt $ScopeMax;$i++){
    if(!$p.Current.IsOffscreen -and !$p.Current.IsPassword -and $p.Current.ControlType.ProgrammaticName -in @('ControlType.Text','ControlType.Heading','ControlType.ListItem','ControlType.Button')){
      $n=$p.Current.Name
      if($n -match '由我們為您負擔|Claude Duet|extra usage|usage covered|額外用量|聊天記錄|chat history'){break}
      if($n -and $n.Length -le 220 -and $n -match '使用量|用量|上限|方案|工作階段|本週|每週|重設|已使用|%|usage|limit|used|reset|plan|session|weekly'){
        $out.Add(($n -replace '[\r\n]+',' ').Trim())
      } elseif ($out.Count -gt 1 -and $ProcessName -eq 'Muse' -and $n) {break}
    }
    $q=$walker.GetFirstChild($p)
    if(!$q){
      while($p -and (($p.GetRuntimeId() -join ',') -ne $rootId)){
        $q=$walker.GetNextSibling($p);if($q){break};$p=$walker.GetParent($p)
      }
    };$p=$q
  };return ,$out.ToArray()
}

function Count-Descendants($el) {
  try { return $el.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition).Count } catch { return 0 }
}

function Invoke-Element($e, [IntPtr]$hwnd, [bool]$allowRealClick = $false) {
  if ($allowRealClick) {
    try {
      $br = $e.Current.BoundingRectangle
      if ($br.Width -gt 0 -and $br.Height -gt 0 -and $br.X -gt -10000 -and $br.Y -gt -10000) {
        [UiaWin32]::FocusForce($hwnd)
        Start-Sleep -Milliseconds 350
        [UiaWin32]::WakeUia($hwnd)
        $br = $e.Current.BoundingRectangle
        if ([UiaWin32]::GetForegroundWindow() -ne $hwnd) { return $null }
        if (![UiaWin32]::RealClick($hwnd,[int]($br.X + $br.Width/2), [int]($br.Y + $br.Height/2))) {return $null}
        return 'RealClick'
      }
    } catch {}
    return $null
  }
  try {
    $ec = $e.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
    if ($ec) {
      if ($ec.Current.ExpandCollapseState -eq 'Collapsed') { $ec.Expand(); return 'Expand' }
    }
  } catch {}
  try { $p = $e.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern); if ($p) { $p.Invoke(); return 'Invoke' } } catch {}
  try { $p = $e.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern); if ($p) { $p.Select(); return 'Select' } } catch {}
  try { $p = $e.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern); if ($p) { $p.Toggle(); return 'Toggle' } } catch {}
  return $null
}

function Find-ClickableByPattern($win, [string]$pattern) {
  $roles = @('ControlType.MenuItem','ControlType.Button','ControlType.TabItem','ControlType.Hyperlink','ControlType.ListItem')
  $all = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  $candidates = @()
  foreach ($e in $all) {
    try {
      $ct = $e.Current.ControlType.ProgrammaticName
      if ($ct -notin $roles) { continue }
      $n = ($e.Current.Name -replace "`r?`n", ' ').Trim()
      if ($n -and $n -match $pattern) {
        $candidates += [pscustomobject]@{ El = $e; Role = $ct; Name = $n }
      }
    } catch {}
  }
  # Prefer MenuItem over Button for multi-step Radix menus, then exact match
  $ordered = $candidates | Sort-Object @{Expression={ if ($_.Role -eq 'ControlType.MenuItem') { 0 } elseif ($_.Role -eq 'ControlType.Button') { 1 } else { 2 } }}, @{Expression={ if ($_.Name -eq $pattern) { 0 } else { 1 } }}
  return ,$ordered
}

function Slice-Scope([string[]]$texts) {
  $arr = @($texts)
  if ($ScopeRegex) {
    $si = -1
    for ($i = 0; $i -lt $arr.Count; $i++) { if ($arr[$i] -match $ScopeRegex) { $si = $i; break } }
    if ($si -ge 0) {
      $end = [Math]::Min($arr.Count - 1, $si + $ScopeMax - 1)
      return ,@($arr[$si..$end])
    }
    return $null
  }
  if ($arr.Count -gt $MaxLines) { return ,$arr[0..($MaxLines - 1)] }
  return ,$arr
}

function Normalize-NavUrl([string]$u) {
  if ($u -match '^https?://') { return $u }
  return 'https://' + $u.TrimStart('/')
}

try {
  if ($Mode -eq 'chrome') {
    $origFg = [UiaWin32]::GetForegroundWindow()
    $pn = $BrowserName
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='$pn.exe'")
    $pids = [System.Collections.Generic.HashSet[uint32]]::new()
    foreach ($p in $procs) { $pids.Add([uint32]$p.ProcessId) | Out-Null }
    $hwnds = [UiaWin32]::FindTop('Chrome_WidgetWin_1', $pids)
    $mainWin = $null
    foreach ($h in $hwnds) { $w = $A::FromHandle($h); if ($w.Current.Name -like '*- Google Chrome') { $mainWin = $w; break } }
    if (-not $mainWin -and $hwnds.Count -gt 0) { $mainWin = $A::FromHandle($hwnds[0]) }
    if (-not $mainWin) { throw 'chrome_window_not_found' }
    $mainHwnd = [IntPtr]$mainWin.Current.NativeWindowHandle
    [UiaWin32]::WakeUia($mainHwnd)
    Start-Sleep -Milliseconds 400

    function Get-ActiveUrl {
      $acond = New-Object System.Windows.Automation.PropertyCondition($A::AutomationIdProperty, 'view_1012')
      $ab = $mainWin.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $acond)
      if (-not $ab) { return '' }
      try { return $ab.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { return '' }
    }
    function Get-VisibleDocTexts {
      $dcond = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
      $docs = @($mainWin.FindAll([System.Windows.Automation.TreeScope]::Descendants, $dcond))
      $best = $null
      $bestArea = 0
      foreach ($d in $docs) {
        try {
          if ($d.Current.IsOffscreen) { continue }
          $br = $d.Current.BoundingRectangle
          if ($br.Width -gt 200 -and $br.Height -gt 200) {
            # Prefer a named doc matching TabTitle if available
            $area = $br.Width * $br.Height
            if ($TabTitle -and $d.Current.Name -eq $TabTitle) { $best = $d; break }
            if ($area -gt $bestArea -or ($area -eq $bestArea -and $d.Current.Name)) {
              $best = $d; $bestArea = $area
            }
          }
        } catch {}
      }
      if (-not $best) { return ,@() }
      return ,(Get-Texts $best 1500 ([bool]$IncludeInteractiveLabels))
    }

    $tcond = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)
    $tabs = @($mainWin.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tcond))
    $origIdx = 0
    for ($i = 0; $i -lt $tabs.Count; $i++) {
      try { if ($tabs[$i].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected) { $origIdx = $i; break } } catch {}
    }

    $targetIdx = -1
    $currUrl = Get-ActiveUrl
    if ($UrlPart -and $currUrl -match '^(?:https://)?gemini\.google\.com/usage/?$') {
      $targetIdx = $origIdx
    }
    if ($targetIdx -lt 0 -and $TabTitle) {
      for ($i = 0; $i -lt $tabs.Count; $i++) {
        if ($tabs[$i].Current.Name -eq $TabTitle) {
          try {
            $tabs[$i].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
            Start-Sleep -Milliseconds 350
            if (-not $UrlPart -or (Get-ActiveUrl) -match '^(?:https://)?gemini\.google\.com/usage/?$') { $targetIdx = $i; break }
          } catch {}
        }
      }
    }
    if ($targetIdx -lt 0) { throw 'gemini_usage_tab_not_found' }
    # Ensure target tab is active before reading
    $tabs = @($mainWin.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tcond))
    if ($targetIdx -lt $tabs.Count) {
      try { $tabs[$targetIdx].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select() } catch {}
    }
    Start-Sleep -Milliseconds 600
    [UiaWin32]::WakeUia($mainHwnd)
    Start-Sleep -Milliseconds 300
    $activeUrl = Get-ActiveUrl
    if ($activeUrl -notmatch '^(?:https://)?gemini\.google\.com/usage/?$') {throw 'unexpected_origin'}
    $texts = Get-VisibleDocTexts
    $scoped = Slice-Scope $texts
    if (-not $scoped) {
      Start-Sleep -Milliseconds 1800
      [UiaWin32]::WakeUia($mainHwnd)
      if ((Get-ActiveUrl) -notmatch '^(?:https://)?gemini\.google\.com/usage/?$') {throw 'unexpected_origin'}
      $texts = Get-VisibleDocTexts
      $scoped = Slice-Scope $texts
    }
    if ($origIdx -ne $targetIdx) {
      $tabs = @($mainWin.FindAll([System.Windows.Automation.TreeScope]::Descendants, $tcond))
      if ($origIdx -lt $tabs.Count) { try { $tabs[$origIdx].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select() } catch {} }
    }
    if ($origFg -ne [IntPtr]::Zero) { [UiaWin32]::SetForegroundWindow($origFg) | Out-Null }
    if (-not $scoped) {
      $sample = @()
      [Console]::Out.Write((@{ ok=$false; error='scope_not_matched'; url=$activeUrl; texts=$sample } | ConvertTo-Json -Compress -Depth 4))
      exit 1
    }
    [Console]::Out.Write((@{ ok=$true; source='chrome-uia'; url=$activeUrl; texts=@($scoped) } | ConvertTo-Json -Compress -Depth 4))
    exit 0
  }

  # APP MODE
  $origFg = [UiaWin32]::GetForegroundWindow()
  $pids = [System.Collections.Generic.HashSet[uint32]]::new()
  $procs = @(Get-CimInstance Win32_Process -Filter "Name='$ProcessName.exe'" -Property ProcessId,Name,ExecutablePath)
  foreach ($p in $procs) {
    if ($ExePathPattern -and $p.ExecutablePath -and $p.ExecutablePath -like $ExePathPattern) { $pids.Add([uint32]$p.ProcessId) | Out-Null }
    elseif (-not $ExePathPattern -and $p.Name.ToLowerInvariant() -eq ($ProcessName.ToLowerInvariant() + '.exe')) {
      if ($p.ExecutablePath -and $p.ExecutablePath -notmatch 'AppData\\Roaming\\npm|\.local\\bin') { $pids.Add([uint32]$p.ProcessId) | Out-Null }
    }
  }
  if ($ProcessName -eq 'Muse') {
    foreach ($p in @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -Property ProcessId,Name,CommandLine)) {
      if ($p.Name -eq 'msedgewebview2.exe' -and $p.CommandLine -like '*--webview-exe-name=Muse*') { $pids.Add([uint32]$p.ProcessId) | Out-Null }
    }
  }
  if ($pids.Count -eq 0) { throw ('process_not_found_' + $ProcessName) }

  $hwnds = [UiaWin32]::FindTop('Chrome_WidgetWin_1', $pids)
  foreach ($h in $hwnds) { [UiaWin32]::WakeUia($h) }
  Start-Sleep -Milliseconds 700

  $diag = @()
  foreach ($h in $hwnds) {
    $wasVis = [UiaWin32]::IsWindowVisible($h)
    $win = $A::FromHandle($h)
    $cnt0 = Count-Descendants $win
    if ($cnt0 -lt 20) { continue }

    $didOpenPopup = $false
    $stepBtns = @()
    foreach ($rawIb in $InvokeButtons) {
      if ($rawIb) {
        foreach ($part in ($rawIb -split ';')) {
          if ($part.Trim().Length -gt 0 -and $part -ne '{}') { $stepBtns += $part.Trim() }
        }
      }
    }
    $scoped = Slice-Scope (Get-Texts $win 1500 ([bool]$IncludeInteractiveLabels))
    if (-not $scoped -and $stepBtns.Count -gt 0) {
      for ($stepIdx = 0; $stepIdx -lt $stepBtns.Count; $stepIdx++) {
        $ib = $stepBtns[$stepIdx]
        $nextIb = if ($stepIdx + 1 -lt $stepBtns.Count) { $stepBtns[$stepIdx + 1] } else { '' }
        # Stop clicking once scope is already visible
        $scoped = Slice-Scope (Get-Texts $win 1500 ([bool]$IncludeInteractiveLabels))
        if ($scoped) { break }
        # Wait briefly in case the previous click is still animating the menu/modal open
        $cands = @(Find-ClickableByPattern $win $ib)
        for ($w = 0; $w -lt 8 -and $cands.Count -eq 0; $w++) {
          Start-Sleep -Milliseconds 250
          [UiaWin32]::WakeUia($h)
          $cands = @(Find-ClickableByPattern $win $ib)
        }
        if ($cands.Count -eq 0) { continue }
        $target = $cands[0].El
        $beforeCnt = Count-Descendants $win
        $act = Invoke-Element $target $h $false
        $progressed = $false
        if ($act) {
          for ($w = 0; $w -lt 6; $w++) {
            Start-Sleep -Milliseconds 250
            [UiaWin32]::WakeUia($h)
            $scoped = Slice-Scope (Get-Texts $win 1500 ([bool]$IncludeInteractiveLabels))
            if ($scoped) { $progressed = $true; $didOpenPopup = $true; break }
            if ($nextIb -and @(Find-ClickableByPattern $win $nextIb).Count -gt 0) { $progressed = $true; $didOpenPopup = $true; break }
            if ((Count-Descendants $win) -ne $beforeCnt) { $progressed = $true; $didOpenPopup = $true; break }
          }
          if ($progressed) { continue }
        }
        # Radix/Electron fallback: bring window up and do DPI-aware 40-byte SendInput click
        $act2 = Invoke-Element $target $h $true
        if ($act2) {
          $didOpenPopup = $true
          for ($w = 0; $w -lt 8; $w++) {
            Start-Sleep -Milliseconds 250
            [UiaWin32]::WakeUia($h)
            $scoped = Slice-Scope (Get-Texts $win 1500 ([bool]$IncludeInteractiveLabels))
            if ($scoped) { break }
            if ($nextIb -and @(Find-ClickableByPattern $win $nextIb).Count -gt 0) { break }
            if ((Count-Descendants $win) -ne $beforeCnt) { break }
          }
        }
      }
      if (-not $scoped) {
        Start-Sleep -Milliseconds 400
        [UiaWin32]::WakeUia($h)
        $scoped = Slice-Scope (Get-Texts $win 1500 ([bool]$IncludeInteractiveLabels))
      }
    }

    if ($scoped -and $scoped.Count -gt 0) {
      if ($ClosePopupAfter -and $didOpenPopup -and [UiaWin32]::GetForegroundWindow() -eq $h) {
        [UiaWin32]::PressEsc()
        Start-Sleep -Milliseconds 250
      }
      if (-not $wasVis) { [UiaWin32]::ShowWindow($h, 0) | Out-Null }
      if ($origFg -ne [IntPtr]::Zero) { [UiaWin32]::SetForegroundWindow($origFg) | Out-Null }
      [Console]::Out.Write((@{ ok=$true; source='app-uia'; processName=$ProcessName; texts=@($scoped) } | ConvertTo-Json -Compress -Depth 4))
      exit 0
    }

    if (-not $wasVis) { [UiaWin32]::ShowWindow($h, 0) | Out-Null }
    $diag += @{ hwnd=[int64]$h; descendants=$cnt0 }
  }

  if ($origFg -ne [IntPtr]::Zero) { [UiaWin32]::SetForegroundWindow($origFg) | Out-Null }
  [Console]::Out.Write((@{ ok=$false; error=('scope_not_found_' + $ProcessName); diag=$diag } | ConvertTo-Json -Compress -Depth 4))
  exit 1
} catch {
  if ($Mode -eq 'chrome' -and $null -ne $tabs -and $null -ne $origIdx -and $origIdx -lt $tabs.Count) { try { $tabs[$origIdx].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select() } catch {} }
  if ($origFg -and $origFg -ne [IntPtr]::Zero) { [UiaWin32]::SetForegroundWindow($origFg) | Out-Null }
  [Console]::Out.Write((@{ ok=$false; error='quota_scope_unavailable' } | ConvertTo-Json -Compress))
  exit 1
}
