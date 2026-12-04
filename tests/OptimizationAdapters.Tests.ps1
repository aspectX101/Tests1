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
    function Get-OptimizationRegistryValue($Definition) {$script:delay}
    function Set-OptimizationRegistryValue($Definition,$Value) {$script:delay=$Value}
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
        $found=Get-OptimizationFiveMRoot
        if ($found -ne $custom) {
            $c=Get-OptimizationRegistryValue @{hive='CurrentUser';path='Software\Classes\fivem\shell\open\command';name=''}
            $m=[regex]::Match([string]$c.value,'^\s*"?([A-Za-z]:\\[^"]*?)\\FiveM\.exe',[Text.RegularExpressions.RegexOptions]::IgnoreCase)
            Write-Output ('DIAG exists={0} kind={1} value={2} match={3} group={4} fn={5}' -f $c.exists,$c.kind,$c.value,$m.Success,$m.Groups[1].Value,((Get-Command Get-OptimizationFiveMRoot).Definition -replace '\s+',' '))
        }
        Assert ($found -eq $custom) ('Custom FiveM folder from the fivem:// handler: got '+$found+' expected '+$custom+' handler '+$script:reg['Software\Classes\fivem\shell\open\command|'].value+' exe present '+[IO.File]::Exists((Join-Path $custom 'FiveM.exe')))
        $script:reg.Remove('Software\Classes\fivem\shell\open\command|')
    }
    function Get-OptimizationRegistryValue($Definition) {$v=$script:reg[$Definition.path+'|'+$Definition.name];if ($v) {$v} else {[pscustomobject]@{exists=$false;kind=$null;value=$null}}}
    function Set-OptimizationRegistryValue($Definition,$Value) {Assert ($Definition.hive -eq 'CurrentUser' -or $Definition.path -notlike '*DirectX*') 'Per user';$script:reg[$Definition.path+'|'+$Definition.name]=$Value}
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
    Write-Output 'PASS: native service/task adapters, delayed start, paused state, SafeMode and dependent-service guard, FiveM graphics preference'
}
