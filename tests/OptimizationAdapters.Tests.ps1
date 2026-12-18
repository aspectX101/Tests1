# Execute the real adapter logic against simulated Windows service/task providers.
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot '../Tweaker.psm1') -Force
& (Get-Module Tweaker) {
    function Assert($c,[string]$m) {if (-not $c) {throw $m}}
    function Expect([scriptblock]$f,[string]$code) {$msg=$null;try {$null=&$f} catch {$msg=$_.Exception.Message};Assert ($msg -eq $code) "Expected $code; got $msg"}
    $script:safe=$false;$script:mode='Automatic';$script:delay=[pscustomobject]@{exists=$true;kind='DWord';value=1}
    $script:controller=[pscustomobject]@{Status='Running';DependentServices=@()}
    $script:controller | Add-Member ScriptMethod Refresh {}
    $script:controller | Add-Member ScriptMethod Dispose {}
    $script:controller | Add-Member ScriptMethod Start {$this.Status='Running'}
    $script:controller | Add-Member ScriptMethod Continue {$this.Status='Running'}
    $script:controller | Add-Member ScriptMethod Stop {$this.Status='Stopped'}
    $script:controller | Add-Member ScriptMethod Pause {$this.Status='Paused'}
    $script:controller | Add-Member ScriptMethod WaitForStatus {param($status,$timeout);if ($this.Status -ne $status) {throw 'simulated_timeout'}}
    function New-OptimizationServiceController([string]$Name) {return $script:controller}
    function Read-SafeModeState {[pscustomobject]@{enabled=$script:safe}}
    function Get-SafeModeService([string]$Name) {[pscustomobject]@{exists=$true;state=$script:controller.Status;startMode=$script:mode}}
    # One definition each (Windows PowerShell 5.1 keeps the first one when a function is defined twice in this block):
    # the service part uses $script:delay, the graphics preference part a small simulated registry.
    $script:reg=$null
    function Get-OptimizationRegistryValue($Definition) {
        if ($null -eq $script:reg) {return $script:delay}
        $v=$script:reg[$Definition.path+'|'+$Definition.name];if ($v) {$v} else {[pscustomobject]@{exists=$false;kind=$null;value=$null}}
    }
    function Set-OptimizationRegistryValue($Definition,$Value) {
        if ($null -eq $script:reg) {$script:delay=$Value;return}
        Assert ($Definition.hive -eq 'CurrentUser') 'Per user';$script:reg[$Definition.path+'|'+$Definition.name]=$Value
    }
    function Set-Service {param($Name,$StartupType,$ErrorAction);$script:mode=$StartupType}
    $start=Get-OptimizationDefinition sysmain_start;$running=Get-OptimizationDefinition sysmain_running
    $beforeStart=Get-OptimizationNativeValue $start;$beforeRun=Get-OptimizationNativeValue $running
    Set-OptimizationNativeValue $start (Get-OptimizationNativeTarget $start $beforeStart)
    Set-OptimizationNativeValue $running (Get-OptimizationNativeTarget $running $beforeRun)
    Assert ($script:mode -eq 'Disabled' -and $script:controller.Status -eq 'Stopped') 'Service disabled and stopped'
    Set-OptimizationNativeValue $start $beforeStart
    Set-OptimizationNativeValue $running $beforeRun
    Assert ($script:mode -eq 'Automatic' -and $script:controller.Status -eq 'Running' -and $script:delay.value -eq 1) 'Delayed automatic and running state restored'
    $script:safe=$true
    Expect {Set-OptimizationNativeValue $start (Get-OptimizationNativeTarget $start $beforeStart)} 'safemode_protects_service'
    Expect {Set-OptimizationNativeValue $running (Get-OptimizationNativeTarget $running $beforeRun)} 'safemode_protects_service'
    $script:safe=$false
    $script:controller.DependentServices=@([pscustomobject]@{Status='Running'})
    Expect {Set-OptimizationNativeValue $running (Get-OptimizationNativeTarget $running $beforeRun)} 'service_has_running_dependents'
    Assert ($script:controller.Status -eq 'Running') 'Never force dependent services off'
    $script:controller.DependentServices=@();$script:controller.Status='Paused'
    $paused=Get-OptimizationNativeValue $running
    Set-OptimizationNativeValue $running ([pscustomobject]@{exists=$true;kind='DWord';value=0})
    Set-OptimizationNativeValue $running $paused
    Assert ($script:controller.Status -eq 'Paused') 'Paused runtime restored'
    $script:taskEnabled=$true;$script:missing=$false
    function Get-ScheduledTask {param($TaskPath,$TaskName,$ErrorAction);if (-not $script:missing) {[pscustomobject]@{Settings=[pscustomobject]@{Enabled=$script:taskEnabled}}}}
    function Disable-ScheduledTask {param($TaskPath,$TaskName,$ErrorAction);$script:taskEnabled=$false}
    function Enable-ScheduledTask {param($TaskPath,$TaskName,$ErrorAction);$script:taskEnabled=$true}
    $task=Get-OptimizationDefinition ceipConsolidator;$before=Get-OptimizationNativeValue $task
    Set-OptimizationNativeValue $task (Get-OptimizationNativeTarget $task $before)
    Assert (-not $script:taskEnabled) 'Task disabled'
    Set-OptimizationNativeValue $task $before
    Assert $script:taskEnabled 'Task enabled state restored'
    $script:missing=$true;$missing=Get-OptimizationNativeValue $task
    Assert (-not $missing.exists -and -not (Get-OptimizationNativeTarget $task $missing).exists) 'Missing optional tasks are not created'
    # Graphics preference per FiveM exe: only GpuPreference changes, other parts of the value stay.
    # FiveM in a custom folder (found through the fivem:// handler) or in the default %LOCALAPPDATA%\FiveM.
    $script:reg=@{};$temp=Join-Path ([IO.Path]::GetTempPath()) ('h1t-gpu-'+[guid]::NewGuid().ToString('N'))
    $savedLocal=$env:LOCALAPPDATA;$env:LOCALAPPDATA=$temp;$script:root=Join-Path $temp 'FiveM'
    $null=New-Item -ItemType Directory -Path $script:root -Force;Set-Content -LiteralPath (Join-Path $script:root 'FiveM.exe') -Value ''
    $script:reg['Software\Classes\fivem\shell\open\command|']=[pscustomobject]@{exists=$true;kind='String';value='"D:\Gone\FiveM.exe" "%1"'}
    Assert ((Get-OptimizationFiveMRoot) -eq $script:root) 'Stale handler falls back to the default folder'
    if ($env:OS -eq 'Windows_NT') {
        $custom=Join-Path $temp 'Games\FiveM';$null=New-Item -ItemType Directory -Path $custom -Force;Set-Content -LiteralPath (Join-Path $custom 'FiveM.exe') -Value ''
        $script:reg['Software\Classes\fivem\shell\open\command|']=[pscustomobject]@{exists=$true;kind='String';value=('"'+(Join-Path $custom 'FiveM.exe')+'" "%1"')}
        Assert ((Get-OptimizationFiveMRoot) -eq $custom) 'Custom FiveM folder from the fivem:// handler'
        $script:reg.Remove('Software\Classes\fivem\shell\open\command|')
    }
    try {
        $gpu=Get-OptimizationDefinition gpuFiveM_b3258
        $key='Software\Microsoft\DirectX\UserGpuPreferences|'+([IO.Path]::Combine($script:root,'FiveM.app\data\cache\subprocess\FiveM_b3258_GTAProcess.exe'))
        $empty=Get-OptimizationNativeValue $gpu
        Assert (-not $empty.exists) 'No preference yet'
        $target=Get-OptimizationNativeTarget $gpu $empty
        Assert ($target.exists -and $target.kind -eq 'String' -and $target.value -eq 'GpuPreference=2;') 'High performance for an exe without a value'
        Set-OptimizationNativeValue $gpu $target
        Assert ($script:reg[$key].value -eq 'GpuPreference=2;') 'Written under the FiveM build exe path'
        Assert (-not (Get-OptimizationDefault gpuFiveM_b3258 $target).exists) 'Switching off without backup removes our value'
        $other=[pscustomobject]@{exists=$true;kind='String';value='SwapEffectUpgradeEnable=1;GpuPreference=1;'}
        $merged=Get-OptimizationNativeTarget $gpu $other
        Assert ($merged.value -eq 'SwapEffectUpgradeEnable=1;GpuPreference=2;') 'Existing parts kept, preference replaced'
        Assert ((Get-OptimizationDefault gpuFiveM_b3258 $merged).value -eq 'SwapEffectUpgradeEnable=1;') 'Default keeps the other parts'
        Assert-OptimizationValue gpuFiveM_b3258 $empty
        Assert ((Get-OptimizationGpuDefinition (Get-OptimizationDefinition gpuFiveM_launcher)).name -eq [IO.Path]::Combine($script:root,'FiveM.exe')) 'Launcher path'
        Expect {Get-OptimizationGpuDefinition @{adapter='gpupref';exe='..\cmd.exe'}} 'invalid_optimization_field'
        $script:reg.Clear();Remove-Item -LiteralPath (Join-Path $script:root 'FiveM.exe') -Force
        Expect {Get-OptimizationNativeValue $gpu} 'fivem_not_found'
    } finally {$env:LOCALAPPDATA=$savedLocal;Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue}
    # H1T.CC gaming power plan against a simulated power configuration (plans with AC values, active plan).
    $balanced='381b4222-f694-41f0-9685-ff5bb260df2e';$h1t=$script:H1TPlanGuid;$proc='54533251-82be-4824-96c1-47b60b740d00'
    $script:plans=@{};$script:active=$balanced;$script:names=@{};$script:failWrite=''
    $script:cpu=[pscustomobject]@{efficiencyClasses=0;lastLevelCaches=1;name='AMD Ryzen 7 7700X'}
    function Get-PowerState {$script:active}
    function Assert-Administrator {}
    function Get-OptimizationCpuLayout {$script:cpu}
    function Invoke-PowerCfg([string[]]$Arguments) {
        switch ($Arguments[0]) {
            '/list' {return (@($script:plans.Keys) -join "`n")}
            '/duplicatescheme' {$script:plans[$Arguments[2]]=@{}+$script:plans[$Arguments[1]];return ''}
            '/changename' {$script:names[$Arguments[1]]=$Arguments[2];return ''}
            '/delete' {Assert ($script:active -ne $Arguments[1]) 'Never delete the active plan';$script:plans.Remove($Arguments[1]);return ''}
            default {throw 'unexpected_powercfg'}
        }
    }
    function Read-OptimizationPowerIndex([string]$Scheme,[string]$Subgroup,[string]$Setting) {$v=$script:plans[$Scheme][$Subgroup+'|'+$Setting];if ($null -eq $v) {$null} else {[long]$v}}
    function Write-OptimizationPowerIndex([string]$Scheme,[string]$Subgroup,[string]$Setting,[long]$Value) {
        if ($script:failWrite -eq $Setting) {throw 'simulated_power_failure'}
        $script:plans[$Scheme][$Subgroup+'|'+$Setting]=$Value
    }
    function Set-OptimizationActivePlan([string]$Scheme) {Assert $script:plans.ContainsKey($Scheme) 'Only existing plans';$script:active=$Scheme}
    function New-Plans {
        $p=@{}
        foreach ($x in $script:H1TPlanSettings) {if ($x.key -ne 'wifi') {$p[$x.sub+'|'+$x.setting]=[long]37}}   # no Wi-Fi card: setting missing
        $p[$proc+'|0cc5b647-c1df-4637-891a-dec35c318583']=[long]10
        $p[$proc+'|893dee8e-2bef-41e0-89c6-b55d0929964c']=[long]5
        $script:plans=@{$balanced=$p;'11111111-2222-3333-4444-555555555555'=@{}+$p};$script:active=$balanced
    }
    $key={param($k) $x=@($script:H1TPlanSettings | Where-Object {$_.key -eq $k})[0];$x.sub+'|'+$x.setting}
    $plan=Get-OptimizationDefinition h1tPlan
    $stateDir=Join-Path ([IO.Path]::GetTempPath()) ('h1t-plan-'+[guid]::NewGuid().ToString('N'));$null=New-Item -ItemType Directory -Path $stateDir
    $savedDir=$script:PerformanceStateDirectory;$script:PerformanceStateDirectory=$stateDir
    try {
        New-Plans
        $before=Get-OptimizationNativeValue $plan
        Assert ($before.kind -eq 'PowerPlan' -and $before.value -eq $balanced) 'Value is the active plan'
        Assert-OptimizationValue h1tPlan $before
        $target=Get-OptimizationNativeTarget $plan $before
        Assert ($target.value -eq $h1t) 'Target is the H1T plan'
        Set-OptimizationNativeValue $plan $target
        Assert ($script:active -eq $h1t -and $script:names[$h1t] -eq 'H1T.CC Gaming') 'Copy created, named and active'
        foreach ($x in $script:H1TPlanSettings) {
            if ($x.key -eq 'wifi') {Assert ($null -eq $script:plans[$h1t][$x.sub+'|'+$x.setting]) 'Missing settings are skipped, not created'}
            else {Assert ($script:plans[$h1t][$x.sub+'|'+$x.setting] -eq $x.value) ('Plan value '+$x.key)}
        }
        Assert ($script:plans[$balanced][(& $key 'parking')] -eq 10 -and $script:plans[$balanced][(& $key 'boost')] -eq 37) 'The original plan stays untouched'
        Assert ($script:plans[$h1t][$proc+'|893dee8e-2bef-41e0-89c6-b55d0929964c'] -eq 5) 'Other values are copied from the active plan'
        # The other power cards keep working on the user's own plan while the H1T plan is active.
        [IO.File]::WriteAllText((Join-Path $stateDir 'windows.power.h1t.json'),(@{version=1;id='windows.power.h1t';status='applied';entries=@(@{field='h1tPlan';before=$before;target=$target})} | ConvertTo-Json -Depth 6))
        Assert ((Get-OptimizationPlanBase) -eq $balanced) 'Own plan from the H1T backup'
        $status=Get-TweakerStatus
        Assert ($status.powerScheme -eq $balanced -and $status.h1tPlan) 'Status: own plan plus H1T flag'
        $cpuMin=Get-OptimizationDefinition cpuMinimum;$park=Get-OptimizationDefinition parkMinimum
        $minBefore=Get-OptimizationNativeValue $cpuMin
        Assert ($minBefore.value -eq ($balanced+'|5')) 'Legacy card reads the own plan'
        Set-OptimizationNativeValue $cpuMin (Get-OptimizationNativeTarget $cpuMin $minBefore)
        Assert ($script:plans[$balanced][$proc+'|893dee8e-2bef-41e0-89c6-b55d0929964c'] -eq 100 -and $script:plans[$h1t][$proc+'|893dee8e-2bef-41e0-89c6-b55d0929964c'] -eq 100) 'Not tuned by the plan: written to both, works now'
        Assert ($script:active -eq $h1t) 'The H1T plan stays active'
        Set-OptimizationNativeValue $park ([pscustomobject]@{exists=$true;kind='Power';value=($balanced+'|50')})
        Assert ($script:plans[$balanced][(& $key 'parking')] -eq 50 -and $script:plans[$h1t][(& $key 'parking')] -eq 100) 'A value the plan tunes stays the plan value'
        Expect {Set-OptimizationNativeValue $park ([pscustomobject]@{exists=$true;kind='Power';value=($h1t+'|10')})} 'power_plan_changed'
        Expect {Invoke-TweakerPerformance apply windows.power.high -StateDirectory $stateDir} 'h1t_plan_active'
        # Default without a backup: back to Balanced; another active plan is left alone.
        Assert ((Get-OptimizationDefault h1tPlan (Get-OptimizationNativeValue $plan)).value -eq $balanced) 'Default is Balanced'
        $other=[pscustomobject]@{exists=$true;kind='PowerPlan';value='11111111-2222-3333-4444-555555555555'}
        Assert ((Get-OptimizationDefault h1tPlan $other).value -eq $other.value) 'Other plans stay'
        # Switching off: own plan active again, copy deleted.
        Set-OptimizationNativeValue $plan $before
        Assert ($script:active -eq $balanced -and -not $script:plans.ContainsKey($h1t)) 'Previous plan active, copy deleted'
        Remove-Item -LiteralPath (Join-Path $stateDir 'windows.power.h1t.json')
        # X3D with two chiplets and CPUs with efficiency cores keep core parking as it was.
        foreach ($cpu in @([pscustomobject]@{efficiencyClasses=0;lastLevelCaches=2;name='AMD Ryzen 9 7950X3D 16-Core Processor'},[pscustomobject]@{efficiencyClasses=1;lastLevelCaches=1;name='13th Gen Intel(R) Core(TM) i7-13700K'})) {
            New-Plans;$script:cpu=$cpu
            Set-OptimizationNativeValue $plan $target
            Assert ($script:plans[$h1t][(& $key 'parking')] -eq 10 -and $script:plans[$h1t][(& $key 'boost')] -eq 2) ('Parking kept: '+$cpu.name)
            Set-OptimizationNativeValue $plan $before
        }
        $script:cpu=[pscustomobject]@{efficiencyClasses=0;lastLevelCaches=2;name='AMD Ryzen 9 7950X'}
        New-Plans;Set-OptimizationNativeValue $plan $target
        Assert ($script:plans[$h1t][(& $key 'parking')] -eq 100) 'Two chiplets without X3D: all cores active'
        Set-OptimizationNativeValue $plan $before
        # A failure half way leaves no trace: own plan active, copy gone.
        New-Plans;$script:failWrite='36687f9e-e3a5-4dbf-b1dc-15eb381c6863'
        Expect {Set-OptimizationNativeValue $plan $target} 'simulated_power_failure'
        Assert ($script:active -eq $balanced -and -not $script:plans.ContainsKey($h1t)) 'Rolled back after a failed write'
        $script:failWrite=''
        # A copy left over from an earlier crash is replaced.
        $script:plans[$h1t]=@{stale=[long]1};Set-OptimizationNativeValue $plan $target
        Assert (-not $script:plans[$h1t].ContainsKey('stale')) 'Stale copy replaced'
        # The saved plan was deleted in Windows meanwhile: restoring falls back to Balanced instead of getting stuck.
        $custom='11111111-2222-3333-4444-555555555555'
        $script:plans.Remove($h1t);$script:active=$custom;Set-OptimizationNativeValue $plan $target;$script:plans.Remove($custom)
        $journal=Join-Path $stateDir 'restore.json'
        $state=[pscustomobject]@{version=1;id='windows.power.h1t';status='applied';entries=@([pscustomobject]@{field='h1tPlan';before=[pscustomobject]@{exists=$true;kind='PowerPlan';value=$custom};target=$target})}
        Restore-OptimizationEntries $state $journal -Checked
        Assert ($script:active -eq $balanced -and -not $script:plans.ContainsKey($h1t)) 'Deleted original plan: Balanced instead'
    } finally {$script:PerformanceStateDirectory=$savedDir;Remove-Item -LiteralPath $stateDir -Recurse -Force -ErrorAction SilentlyContinue}
    Write-Output 'PASS: native service/task adapters, delayed start, paused state, SafeMode and dependent-service guard, FiveM graphics preference, H1T.CC gaming power plan'
}
