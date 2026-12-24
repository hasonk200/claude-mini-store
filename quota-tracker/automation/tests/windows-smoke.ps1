[CmdletBinding()]param()
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
foreach($rel in @('collect-quota.ps1','update-quota.ps1','providers/read-uia.ps1','providers/desktop-quota.ps1','tests/windows-smoke.ps1')){
 $path=Get-Item -LiteralPath (Join-Path $root $rel)
 $errors=$null;$tokens=$null;[System.Management.Automation.Language.Parser]::ParseFile($path.FullName,[ref]$tokens,[ref]$errors)|Out-Null
 if($errors.Count){throw "Parser error in $($path.Name)"}
}
& node --test (Join-Path $PSScriptRoot 'providers.test.mjs') (Join-Path $PSScriptRoot 'sync.test.mjs') (Join-Path $PSScriptRoot 'windows-bridge.test.mjs')
if($LASTEXITCODE){throw 'provider tests failed'}
Add-Type -AssemblyName UIAutomationClient
$rootElement=[System.Windows.Automation.AutomationElement]::RootElement
if(-not $rootElement){throw 'UI Automation unavailable'}
# Intentional synthetic missing panel: never touches a real account or real usage data.
$fixture=[System.IO.Path]::GetTempFileName()
try {
 [IO.File]::WriteAllText($fixture,'{"providers":{"muse":{}}}')
 $r=& node (Join-Path $root 'cli.mjs') collect --config $fixture --run-id isolated-smoke --pending muse
 if($LASTEXITCODE){throw 'collector process failed'}
} finally { [IO.File]::Delete($fixture) }
$obj=($r -join '') | ConvertFrom-Json
if($obj.submitted -ne 0 -or $obj.collected -ne 0 -or $obj.pending -notcontains 'muse'){throw 'expected isolated missing Muse provider'}
'PASS PowerShell AST, UI Automation root, provider fixtures, safe fallback'
