[CmdletBinding()]param([Parameter(Mandatory)][string]$RunId,[Parameter(Mandatory)][string[]]$Pending,[string]$Config,[string]$Snapshot)
$ErrorActionPreference='Stop'
$a=@((Join-Path $PSScriptRoot 'cli.mjs'),'collect','--run-id',$RunId,'--pending',($Pending -join ','))
if($Config){$a+=@('--config',$Config)}
if($Snapshot){$a+=@('--snapshot',$Snapshot)}
& node @a
exit $LASTEXITCODE
