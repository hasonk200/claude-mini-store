# Read only a user-configured, visible usage Group/Pane in one process window.
[CmdletBinding()]param([Parameter(Mandatory)][string]$ProcessName,[string]$WindowTitle='',[Parameter(Mandatory)][string]$PanelName)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$matches=@(Get-Process -Name $ProcessName -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -ne 0 -and (!$WindowTitle -or $_.MainWindowTitle -ceq $WindowTitle)})
if($matches.Count -ne 1){throw 'usage_window_not_unique'}
$win=[System.Windows.Automation.AutomationElement]::FromHandle($matches[0].MainWindowHandle)
$t=[System.Windows.Automation.AutomationElement]
$panels=@(foreach($label in $PanelName.Split('|')){
 $name=[System.Windows.Automation.PropertyCondition]::new($t::NameProperty,$label)
 $win.FindAll([System.Windows.Automation.TreeScope]::Descendants,$name) | Where-Object { $_.Current.ControlType.ProgrammaticName -in 'ControlType.Group','ControlType.Pane','ControlType.Custom' -and -not $_.Current.IsOffscreen }
})
if($panels.Count -ne 1){throw 'usage_panel_not_unique'}
$filter=[System.Windows.Automation.PropertyCondition]::new($t::ControlTypeProperty,[System.Windows.Automation.ControlType]::Text)
$els=$panels[0].FindAll([System.Windows.Automation.TreeScope]::Descendants,$filter)
if($els.Count -gt 128){throw 'scope_too_large'}
$parts=@($panels[0].Current.Name; foreach($el in $els){if(-not $el.Current.IsOffscreen -and -not $el.Current.IsPassword){$el.Current.Name}})
$result=$parts -join [Environment]::NewLine
if($result.Length -gt 8192){throw 'scope_too_large'}
[Console]::Write($result)
