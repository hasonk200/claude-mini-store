[CmdletBinding()]param(
 [Parameter(Mandatory)][string]$PrototypeDirectory,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$CollectorSha256,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$UiaSha256,
 [string]$ClaudeMenuLabel,
 [switch]$IsolatedQA
)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $PrototypeDirectory).Path
if ((Get-FileHash -LiteralPath (Join-Path $dir 'collect-quota.mjs')).Hash -ne $CollectorSha256 -or (Get-FileHash -LiteralPath (Join-Path $dir 'uia-read.ps1')).Hash -ne $UiaSha256){throw 'prototype_sha_mismatch'}
$name=if($IsolatedQA){'Quota Tracker - Isolated QA.lnk'}else{'Quota Tracker - One Click.lnk'}
$link=Join-Path ([Environment]::GetFolderPath('Desktop')) $name
if(Test-Path -LiteralPath $link){throw 'Shortcut exists; existing shortcut was not replaced'}
$config=Join-Path $PSScriptRoot 'config.json'
$src=if(Test-Path -LiteralPath $config){$config}else{Join-Path $PSScriptRoot 'config.example.json'}
$data=Get-Content -LiteralPath $src -Raw | ConvertFrom-Json
if(!$ClaudeMenuLabel -and $data.prototype){$ClaudeMenuLabel=$data.prototype.claudeMenuLabel}
$data | Add-Member -NotePropertyName prototype -NotePropertyValue ([pscustomobject]@{directory=$dir;collectorSha256=$CollectorSha256.ToLowerInvariant();uiaSha256=$UiaSha256.ToLowerInvariant();claudeMenuLabel=$ClaudeMenuLabel}) -Force
[IO.File]::WriteAllText($config,($data|ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
$ws=New-Object -ComObject WScript.Shell
$l=$ws.CreateShortcut($link);$entry=if($IsolatedQA){'Run-Quota-Isolated-Test.cmd'}else{'Run-Quota-Once.cmd'};$l.TargetPath=Join-Path $PSScriptRoot $entry;$l.WorkingDirectory=$PSScriptRoot;$l.Description='Collect fresh quota snapshot and update authorized tracker round';$l.Save()
Write-Output 'Shortcut created; no website records, accounts, or browser sessions were accessed.'
