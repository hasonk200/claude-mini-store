[CmdletBinding()]param([switch]$DryRun,[switch]$Setup,[switch]$OneClick,[string]$Config,[string]$Snapshot)
$ErrorActionPreference='Stop'
$action=if($Setup){'setup'}elseif($OneClick){'one-click'}else{'update'}
$a=@((Join-Path $PSScriptRoot 'cli.mjs'),$action)
if($Config){$a+=@('--config',$Config)}
if($DryRun){$a+='--dry-run'}
if($Snapshot){$a+=@('--snapshot',$Snapshot)}
& node @a
exit $LASTEXITCODE
