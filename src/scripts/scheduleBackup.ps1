[CmdletBinding(SupportsShouldProcess)]
param([ValidatePattern('^([01][0-9]|2[0-3]):[0-5][0-9]$')][string]$At = '20:00')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$node = (Get-Command node.exe -CommandType Application).Source
$name = 'Catalogue-Backup'
if ($PSCmdlet.ShouldProcess($name, "Register daily Docker backup at $At")) {
    $action = New-ScheduledTaskAction -Execute $node -Argument '"src\scripts\backup.js" backup' -WorkingDirectory $root
    $time = [datetime]::ParseExact($At,'HH:mm',[cultureinfo]::InvariantCulture)
    $trigger = New-ScheduledTaskTrigger -Daily -At $time
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings
}
