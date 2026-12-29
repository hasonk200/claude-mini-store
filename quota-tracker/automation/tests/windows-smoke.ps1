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
# Missing tracker settings must stop before launching a browser or a real provider.
$fixture=[System.IO.Path]::GetTempFileName()
$diag=[System.IO.Path]::GetTempFileName()
try {
 [IO.File]::WriteAllText($fixture,'{"providers":{"muse":{}}}')
 $mode=$ErrorActionPreference
 try {$ErrorActionPreference='Continue'; & node (Join-Path $root 'cli.mjs') collect --config $fixture --run-id isolated-smoke --pending muse 2>$diag; $status=$LASTEXITCODE}
 finally {$ErrorActionPreference=$mode}
 if($status -eq 0 -or (Get-Content -Raw $diag) -notmatch 'confirm_current_subscription_settings'){throw 'collector did not stop at unknown subscriptions'}
} finally { [IO.File]::Delete($fixture);[IO.File]::Delete($diag) }
'PASS PowerShell AST, UI Automation root, provider fixtures, and fail-closed collection'
