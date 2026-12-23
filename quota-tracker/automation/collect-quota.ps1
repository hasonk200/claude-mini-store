[CmdletBinding()]param([Parameter(Mandatory)][string]$RunId,[Parameter(Mandatory)][string[]]$Pending,[string]$Config)
$ErrorActionPreference='Stop'
$a=@((Join-Path $PSScriptRoot 'cli.mjs'),'collect','--run-id',$RunId,'--pending',($Pending -join ','))
if($Config){$a+=@('--config',$Config)}
& node @a
exit $LASTEXITCODE
