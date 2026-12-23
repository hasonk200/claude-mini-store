[CmdletBinding()]param([Parameter(Mandatory)][string]$MenuLabel)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$a=[Windows.Automation.AutomationElement];$scope=[Windows.Automation.TreeScope]::Descendants
function Window { $p=@(Get-Process -Name Claude -ErrorAction SilentlyContinue | where MainWindowHandle -ne 0);if($p.Count -eq 1){return $a::FromHandle($p[0].MainWindowHandle)};return $null }
function Find($w,[string[]]$names,[string[]]$roles){
 $out=@();foreach($name in $names){$condition=New-Object Windows.Automation.PropertyCondition($a::NameProperty,$name);$out+=@($w.FindAll($scope,$condition)|where {!$_.Current.IsOffscreen -and !$_.Current.IsPassword -and $_.Current.ControlType.ProgrammaticName -in $roles})};return $out
}
function Plan($w){return @(Find $w @('您的方案','Your plan','您的使用量') @('ControlType.Text','ControlType.Heading','ControlType.List')).Count -gt 0}
function PlanRows($w){
 $lists=@(Find $w @('您的方案','Your plan','您的使用量') @('ControlType.List'))
 if($lists.Count -ne 1){throw 'plan_list_not_unique'}
 $cond=New-Object Windows.Automation.PropertyCondition($a::ControlTypeProperty,[Windows.Automation.ControlType]::ListItem)
 $rows=@($lists[0].FindAll($scope,$cond)|where {!$_.Current.IsOffscreen -and !$_.Current.IsPassword}|foreach {$_.Current.Name}|where {$_ -and $_.Length -le 180 -and $_ -match '^5\s*小時|^5[- ]hour|^目前工作階段|^Current session|^本週|^Weekly' })
 if($rows.Count -ne 2){throw 'plan_rows_not_unique'}
 [Console]::Write((@{rows=$rows;observedAt=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json -Compress))
 exit 0
}
function Usage($w){return @(Find $w @('使用量','Usage') @('ControlType.Button'))}
try {
 $w=Window
 if(!$w){$app=@(Get-StartApps|where {$_.Name -eq 'Claude' -and $_.AppID -eq 'Claude_pzs8sxrjxfjjc!Claude'});if($app.Count -ne 1){throw 'app_not_unique'};Start-Process explorer.exe "shell:AppsFolder\$($app[0].AppID)";for($i=0;$i-lt 12 -and !$w;$i++){Start-Sleep -Milliseconds 250;$w=Window}}
 if(!$w){throw 'window_unavailable'}
 if(Plan $w){for($i=0;$i-lt 5;$i++){try{PlanRows $w}catch{Start-Sleep -Milliseconds 200}};throw 'plan_rows_unavailable'}
 $u=@(Usage $w)
 if($u.Count -eq 0){
  $setting=@(Find $w @('設定','Settings') @('ControlType.MenuItem'))
  if($setting.Count -eq 0){
   $x=@(Find $w @($MenuLabel) @('ControlType.Text'))
   if($x.Count-ne 1){throw 'profile_not_unique'}
   $button=[Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($x[0])
   if($button.Current.ControlType.ProgrammaticName -ne 'ControlType.Button' -or !$button.Current.Name.StartsWith($MenuLabel)){throw 'profile_button_mismatch'}
   $expand=$button.GetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern)
   if($expand.Current.ExpandCollapseState -eq 'Collapsed'){$expand.Expand()}
   Start-Sleep -Milliseconds 350
   $setting=@(Find $w @('設定','Settings') @('ControlType.MenuItem'))
  }
  if($setting.Count -ne 1){throw 'settings_not_unique'}
  $setting[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  for($i=0;$i-lt 10 -and $u.Count-eq 0;$i++){Start-Sleep -Milliseconds 200;$u=@(Usage $w)}
 }
 if($u.Count -ne 1){throw 'usage_not_unique'}
 $u[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
 for($i=0;$i-lt 10;$i++){Start-Sleep -Milliseconds 200;if(Plan $w){try{PlanRows $w}catch{}}}
 throw 'quota_plan_unavailable'
}catch{'CLAUDE_PLAN_PENDING';exit 1}
