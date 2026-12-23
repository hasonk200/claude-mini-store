[CmdletBinding()]param()
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$a=[Windows.Automation.AutomationElement];$scope=[Windows.Automation.TreeScope]::Descendants
$target=$null;$old=$null
try{
 $candidates=@()
 foreach($p in @(Get-Process -Name chrome -ErrorAction SilentlyContinue|where MainWindowHandle -ne 0)){
  $w=$a::FromHandle($p.MainWindowHandle)
  $cond=New-Object Windows.Automation.PropertyCondition($a::NameProperty,'用量')
  foreach($tab in @($w.FindAll($scope,$cond)|where {$_.Current.ControlType.ProgrammaticName -eq 'ControlType.TabItem' -and !$_.Current.IsOffscreen})){
   $candidates+=@{w=$w;tab=$tab}
  }
 }
 if($candidates.Count-ne 1){throw 'usage_tab_not_unique'}
 $w=$candidates[0].w;$target=$candidates[0].tab
 $cond=New-Object Windows.Automation.PropertyCondition($a::ControlTypeProperty,[Windows.Automation.ControlType]::TabItem)
 $selected=@($w.FindAll($scope,$cond)|where {try{$_.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected}catch{$false}})
 if($selected.Count-ne 1){throw 'selected_tab_not_unique'}
 $old=$selected[0];$target.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select()
 Start-Sleep -Milliseconds 400
 $address=$w.FindFirst($scope,(New-Object Windows.Automation.PropertyCondition($a::AutomationIdProperty,'view_1012')))
 if(!$address -or $address.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).Current.Value -notmatch '^(?:https://)?gemini\.google\.com/usage/?$'){throw 'unexpected_origin'}
 $docCond=New-Object Windows.Automation.PropertyCondition($a::NameProperty,'用量')
 $docs=@($w.FindAll($scope,$docCond)|where {$_.Current.ControlType.ProgrammaticName -eq 'ControlType.Document'})
 if($docs.Count-ne 1){throw 'usage_document_not_unique'}
 $listCond=New-Object Windows.Automation.PropertyCondition($a::ControlTypeProperty,[Windows.Automation.ControlType]::ListItem)
 $rows=@($docs[0].FindAll($scope,$listCond)|where {!$_.Current.IsPassword}|foreach {$_.Current.Name}|where {$_ -and $_.Length-le 200 -and $_ -match '^目前使用量|^每週上限|^Current usage|^Weekly limit'})
 if($rows.Count-ne 2){throw 'usage_rows_not_unique'}
 [Console]::Write((@{rows=$rows;observedAt=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json -Compress))
} catch {'GEMINI_USAGE_PENDING';exit 1}
finally{
 if($old -and $target){
  try{if($target.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected){$old.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select()}}catch{}
 }
}
