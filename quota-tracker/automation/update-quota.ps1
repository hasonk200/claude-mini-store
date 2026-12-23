[CmdletBinding()]param([switch]$DryRun,[switch]$Setup,[string]$Config)
$ErrorActionPreference='Stop'
$action=if($Setup){'setup'}else{'update'}
$a=@((Join-Path $PSScriptRoot 'cli.mjs'),$action)
if($Config){$a+=@('--config',$Config)}
if($DryRun){$a+='--dry-run'}
& node @a
exit $LASTEXITCODE
