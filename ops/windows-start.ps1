# Preview by default. Use -Install to register a per-user logon task.
[CmdletBinding()]
param([switch]$Install)

$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$Entry = Join-Path $Repo 'self-host.mjs'
$NodePath = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
if (!(Test-Path -LiteralPath $Entry -PathType Leaf)) { throw 'Missing self-host.mjs' }
$Arguments = '"' + $Entry + '" start'
$Name = 'InfoDiff-Reader'
if (!$Install) {
    Write-Output "Preview only. At user logon run $NodePath $Arguments"
    return
}
$Account = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$Action = New-ScheduledTaskAction -Execute $NodePath -Argument $Arguments -WorkingDirectory $Repo
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $Account
$Principal = New-ScheduledTaskPrincipal -UserId $Account -LogonType Interactive -RunLevel Limited
$Settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $Name -Trigger $Trigger -Action $Action -Principal $Principal -Settings $Settings
