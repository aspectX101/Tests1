# Simulated restore point provider; never creates/deletes real Windows checkpoints.
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot '../Tweaker.psm1') -Force
& (Get-Module Tweaker) {
    function Assert($Condition,[string]$Message) {if (-not $Condition) {throw $Message}}
    $script:points=@(); $script:created=0; $script:failCreate=$false; $script:invisible=$false; $script:frequency=$false
    function Get-ComputerRestorePoint { [CmdletBinding()]param(); $script:points }
    function Checkpoint-Computer {
        [CmdletBinding()]param($Description,$RestorePointType)
        if ($script:failCreate) {throw 'restore_point_not_created'}
        # Windows' own limit: a warning, no new point (text as on an English Windows)
        if ($script:frequency) {Write-Warning "A new system restore point cannot be created because one has already been created within the past 1440 minutes. The frequency of restore point creation can be changed by creating the DWORD value 'SystemRestorePointCreationFrequency' under the registry key 'HKLM\Software\Microsoft\Windows NT\CurrentVersion\SystemRestore'."; return}
        $script:created++
        if (-not $script:invisible) {$script:points+= [pscustomobject]@{Description=$Description;CreationTime=[DateTime]::UtcNow}}
    }
    New-TweakerRestorePoint
    Assert ($script:created -eq 1) 'Initial checkpoint created and verified'
    New-TweakerRestorePoint
    Assert ($script:created -eq 1) 'Subsequent tweaks reuse recent verified point'
    # Within one backend process Windows is asked only once (restore all, batches).
    $queries=0; $script:points=@(); function Get-ComputerRestorePoint { [CmdletBinding()]param(); $script:queries++; $script:points }
    $script:queries=0; New-TweakerRestorePoint; New-TweakerRestorePoint
    Assert ($script:queries -eq 0 -and $script:created -eq 1) 'A verified point is not looked up again in the same process'
    function Get-ComputerRestorePoint { [CmdletBinding()]param(); $script:points }
    # Every following scenario stands for a new backend process.
    $script:RestorePointReady=$false
    $script:points=@([pscustomobject]@{Description=('Tweaker-' + 'a'*32);CreationTime=[DateTime]::UtcNow.AddHours(-25)})
    New-TweakerRestorePoint
    Assert ($script:created -eq 2) 'Expired checkpoint not reused'
    foreach ($point in @(
        [pscustomobject]@{Description='Other application';CreationTime=[DateTime]::UtcNow},
        [pscustomobject]@{Description=('Tweaker-' + 'a'*32);CreationTime=[DateTime]::UtcNow.AddDays(1)},
        [pscustomobject]@{Description=('Tweaker-' + 'a'*32);CreationTime='corrupt'}
    )) {
        $script:points=@($point); $script:failCreate=$true; $failed=$false; $script:RestorePointReady=$false
        try {New-TweakerRestorePoint} catch {$failed=$_.Exception.Message -eq 'restore_point_not_created'}
        Assert $failed 'Do not use foreign, future or malformed checkpoints as fallback'
    }
    # Windows' 24 h limit with a recent restore point of another program: that point already covers the change
    $script:failCreate=$false; $script:frequency=$true
    $script:points=@([pscustomobject]@{Description='Windows Update';CreationTime=[DateTime]::UtcNow.AddHours(-3)})
    $script:RestorePointReady=$false
    $out=@(New-TweakerRestorePoint 3>&1)
    Assert ($out.Count -eq 0) 'The frequency warning is collected, not written to the output'
    # ...but never without any recent point, nor with a future or malformed one
    foreach ($point in @('none', [pscustomobject]@{Description='Windows Update';CreationTime=[DateTime]::UtcNow.AddHours(-30)},
        [pscustomobject]@{Description='Windows Update';CreationTime=[DateTime]::UtcNow.AddDays(1)}, [pscustomobject]@{Description='Windows Update';CreationTime='corrupt'})) {
        $script:points=if ($point -eq 'none') {@()} else {@($point)}; $failed=$false; $script:RestorePointReady=$false
        try {New-TweakerRestorePoint} catch {$failed=$_.Exception.Message -eq 'restore_point_not_created' -and $_.Exception.Data['detail'] -match '1440'}
        Assert $failed 'Without a recent valid restore point the limit still blocks, with the Windows reason as detail'
    }
    $script:frequency=$false
    $script:points=@(); $script:failCreate=$false; $script:invisible=$true; $failed=$false; $script:RestorePointReady=$false
    try {New-TweakerRestorePoint} catch {$failed=$_.Exception.Message -eq 'restore_point_not_created'}
    Assert $failed 'Creation must be verified in Windows provider'
    # Shadow copy service disabled (seen on a user's laptop): a stable code instead of the raw Windows text.
    $script:invisible=$false; $script:RestorePointReady=$false; $script:points=@()
    function Checkpoint-Computer { [CmdletBinding()]param($Description,$RestorePointType); throw [ComponentModel.Win32Exception]::new(1058) }
    $code=$null; try {New-TweakerRestorePoint} catch {$code=$_.Exception.Message; $detail=$_.Exception.Data['detail']}
    Assert ($code -eq 'restore_point_service_disabled' -and $detail) "Disabled shadow copy service is reported as its own code ($code)"
    # Any other Windows failure: the general code, never the localized Windows text.
    function Checkpoint-Computer { [CmdletBinding()]param($Description,$RestorePointType); throw 'Systemschutz ist deaktiviert.' }
    function Test-RestorePointServiceDisabled { $false }
    $code=$null; try {New-TweakerRestorePoint} catch {$code=$_.Exception.Message; $detail=$_.Exception.Data['detail']}
    Assert ($code -eq 'restore_point_not_created' -and $detail -eq 'Systemschutz ist deaktiviert.') "Other failures keep the general code with the Windows text as detail ($code)"
    $script:RestorePointReady=$false
    function Get-ComputerRestorePoint { [CmdletBinding()]param(); throw 'provider broken' }
    $code=$null; try {New-TweakerRestorePoint} catch {$code=$_.Exception.Message}
    Assert ($code -eq 'restore_point_not_created') 'Reading the restore points fails with a stable code too'
    Write-Output 'Checkpoint tests passed'
}
