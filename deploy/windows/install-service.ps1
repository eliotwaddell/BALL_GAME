# Run in PowerShell from the repo folder:  powershell -ExecutionPolicy Bypass -File deploy\windows\install-service.ps1
# Registers a task that starts the shogi.moe server whenever you log in, and restarts it if it crashes.
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "server\index.mjs" -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "shogi.moe server" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName "shogi.moe server"
Write-Host "shogi.moe server installed and started: http://localhost:8787"
Write-Host "Remove it with:  Unregister-ScheduledTask -TaskName 'shogi.moe server' -Confirm:`$false"
