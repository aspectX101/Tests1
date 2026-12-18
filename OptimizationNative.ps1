# Fixed adapters only. All persistence and operation locks live in Optimization.ps1.
$script:ExtendedOptimization = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'OptimizationCatalog.json') -Raw | ConvertFrom-Json
$script:ExtendedCatalogCache=@()
. (Join-Path $PSScriptRoot 'OptimizationNetwork.ps1')

function Get-ExtendedOptimizationCatalog {
    if ($script:ExtendedCatalogCache.Count -gt 0) {return $script:ExtendedCatalogCache}
    $script:ExtendedCatalogCache=@(foreach ($entry in $script:ExtendedOptimization.tweaks) {
        $result=@{}
        foreach ($property in $entry.PSObject.Properties) {$result[$property.Name]=$property.Value}
        foreach ($key in @('name','description')) {
            $result[$key]=@{}
            foreach ($language in @('de','en','it')) {$result[$key][$language]=$entry.$key.$language}
        }
        [pscustomobject]$result
    })
    return $script:ExtendedCatalogCache
}
function Get-ExtendedOptimizationDefinition([string]$Field) {
    $property=$script:ExtendedOptimization.fields.PSObject.Properties[$Field]
    if ($null -eq $property) {throw 'invalid_optimization_field'}
    $result=@{}
    foreach ($p in $property.Value.PSObject.Properties) {$result[$p.Name]=$p.Value}
    if ($result.adapter -eq 'service' -and $result.part -eq 'start') {$result.kind='ServiceStart'}
    return $result
}
function Assert-OptimizationAvailable([string]$Id) {
    $entry=@($script:ExtendedOptimization.tweaks | Where-Object id -eq $Id)
    if ($entry.Count -eq 0) {return}
    $e=$entry[0]
    if ($e.PSObject.Properties['unavailable']) {throw $e.unavailable}
    if ($e.PSObject.Properties['feature']) {
        if ($e.feature -eq 'recall') {
            $platform=Get-SafeModePlatform
            $version=Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
            if ($platform.build -lt 26100 -or ($platform.build -eq 26100 -and [int]$version.UBR -lt 3915) -or $platform.edition -notmatch '^(Professional|Enterprise|Education|IoTEnterprise)') {throw 'recall_policy_unavailable'}
        }
        if ($e.feature -eq 'legacyCopilot' -and (Get-SafeModePlatform).build -ge 26100) {throw 'legacy_feature_unavailable'}
        if ($e.feature -eq 'office' -and -not (Test-Path 'HKLM:\SOFTWARE\Microsoft\Office\16.0') -and -not (Test-Path 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Office\16.0')) {throw 'optional_component_missing'}
    }
    if ($Id -eq 'windows.ceip.off') {
        $found=$false
        foreach ($f in $e.fields) {if ((Get-OptimizationValue $f).exists) {$found=$true}}
        if (-not $found) {throw 'optional_component_missing'}
    }
}
function Assert-OptimizationServiceGuard([string[]]$Fields) {
    foreach ($field in $Fields) {
        $d=Get-OptimizationDefinition $field
        if ($d.adapter -eq 'service' -and $d.service -ne 'MMCSS' -and (Read-SafeModeState).enabled) {throw 'safemode_protects_service'}
    }
}
function Initialize-OptimizationPowerApi {
    if ('Tweaker.PowerSettings' -as [type]) {return}
    Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
namespace Tweaker {
 public static class PowerSettings {
  [DllImport("kernel32.dll")] static extern bool GetSystemCpuSetInformation(IntPtr info, uint length, out uint returned, IntPtr process, uint flags);
  // [highest efficiency class, number of last-level caches]: >0 means performance + efficiency cores,
  // 2 caches on a Ryzen = two chiplets. Read from SYSTEM_CPU_SET_INFORMATION (Type 0 = CpuSet).
  public static int[] CpuLayout() {
   uint length; GetSystemCpuSetInformation(IntPtr.Zero,0,out length,IntPtr.Zero,0);
   if (length==0 || length>1048576) return new int[] {0,0};
   var p=Marshal.AllocHGlobal((int)length);
   try {
    if (!GetSystemCpuSetInformation(p,length,out length,IntPtr.Zero,0)) return new int[] {0,0};
    int offset=0,efficiency=0; var caches=new HashSet<byte>();
    while (offset+19<=length) {
     int size=Marshal.ReadInt32(p,offset);
     if (Marshal.ReadInt32(p,offset+4)==0) {caches.Add(Marshal.ReadByte(p,offset+16));efficiency=Math.Max(efficiency,(int)Marshal.ReadByte(p,offset+18));}
     if (size<=0) break; offset+=size;
    }
    return new int[] {efficiency,caches.Count};
   } finally {Marshal.FreeHGlobal(p);}
  }
  [DllImport("powrprof.dll")] public static extern uint PowerReadACValueIndex(IntPtr root, ref Guid scheme, ref Guid subgroup, ref Guid setting, out uint value);
  [DllImport("powrprof.dll")] public static extern uint PowerWriteACValueIndex(IntPtr root, ref Guid scheme, ref Guid subgroup, ref Guid setting, uint value);
  [DllImport("powrprof.dll")] public static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);
  [DllImport("powrprof.dll")] [return:MarshalAs(UnmanagedType.U1)] static extern bool GetPwrCapabilities(IntPtr caps);
  public static bool HiberFilePresent() {
   var p=Marshal.AllocHGlobal(128);
   try { if(!GetPwrCapabilities(p)) throw new InvalidOperationException("power_state_unavailable"); return Marshal.ReadByte(p,8)!=0; }
   finally {Marshal.FreeHGlobal(p);}
  }
 }
}
'@ -ErrorAction Stop
}
# Some PCs refuse a power API write (plan locked by another tool or by policy). powercfg gets one
# second attempt; if that fails too, the error code keeps the Windows reason for the UI.
function Get-OptimizationPowerError([uint32]$Code) {
    switch ($Code) {
        5 {'power_setting_access_denied'}
        87 {'power_setting_rejected'}
        default {'power_setting_write_failed'}
    }
}
function Invoke-OptimizationPowerFallback([uint32]$Code,[string[]]$Arguments) {
    $why=''
    try {$null=Invoke-PowerCfg $Arguments; return} catch { # powercfg refused as well: report the API reason
        $why=[string]$_.Exception.Data['detail']; if (-not $why) {$why=$_.Exception.Message}
    }
    throw (New-TweakerError (Get-OptimizationPowerError $Code) ('Windows power API error {0} (0x{0:X}); {1}' -f $Code,$why))
}
# Power setting helpers (AC = on mains). Read gives $null when this PC does not have the setting.
function Read-OptimizationPowerIndex([string]$Scheme,[string]$Subgroup,[string]$Setting) {
    Initialize-OptimizationPowerApi
    $g=[guid]$Scheme;$sub=[guid]$Subgroup;$set=[guid]$Setting;$index=[uint32]0
    if ([Tweaker.PowerSettings]::PowerReadACValueIndex([IntPtr]::Zero,[ref]$g,[ref]$sub,[ref]$set,[ref]$index) -ne 0) {return $null}
    return [long]$index
}
function Write-OptimizationPowerIndex([string]$Scheme,[string]$Subgroup,[string]$Setting,[long]$Value) {
    Initialize-OptimizationPowerApi
    $g=[guid]$Scheme;$sub=[guid]$Subgroup;$set=[guid]$Setting
    $code=[Tweaker.PowerSettings]::PowerWriteACValueIndex([IntPtr]::Zero,[ref]$g,[ref]$sub,[ref]$set,[uint32]$Value)
    if ($code -ne 0) {Invoke-OptimizationPowerFallback $code @('/setacvalueindex',$Scheme,$Subgroup,$Setting,[string]$Value)}
}
# Activating a plan (again) is also what makes Windows use its changed values.
function Set-OptimizationActivePlan([string]$Scheme) {
    Initialize-OptimizationPowerApi
    $g=[guid]$Scheme
    $code=[Tweaker.PowerSettings]::PowerSetActiveScheme([IntPtr]::Zero,[ref]$g)
    if ($code -ne 0) {Invoke-OptimizationPowerFallback $code @('/setactive',$Scheme)}
}
function Test-OptimizationPlanExists([string]$Scheme) {
    (Invoke-PowerCfg @('/list')) -match [regex]::Escape($Scheme)
}
function Get-OptimizationCpuLayout {
    Initialize-OptimizationPowerApi
    $layout=[Tweaker.PowerSettings]::CpuLayout()
    [pscustomobject]@{efficiencyClasses=$layout[0];lastLevelCaches=$layout[1];name=(@(Get-CimInstance Win32_Processor | ForEach-Object Name) -join ', ')}
}

# H1T.CC gaming power plan: a copy of the user's active plan with tuned mains (AC) values; battery values stay.
# The tweak's value is the active plan. Applying copies the active plan under a fixed GUID, writes the values and
# activates the copy; restoring activates the saved plan again and deletes the copy.
$script:H1TPlanGuid='bbaca4cb-9e53-450e-b79d-5cfa44e36f5f'
$script:H1TPlanName='H1T.CC Gaming'
$script:H1TPlanProcessor='54533251-82be-4824-96c1-47b60b740d00'
$script:H1TPlanSettings=@(
    # Clock control ("governor"): boost right away, step up at once, step down slowly.
    @{key='boost';sub=$script:H1TPlanProcessor;setting='be337238-0d82-4146-a960-4f3749d470c7';value=2}     # boost mode: aggressive
    @{key='epp';sub=$script:H1TPlanProcessor;setting='36687f9e-e3a5-4dbf-b1dc-15eb381c6863';value=0}       # energy/performance preference: performance
    @{key='incThreshold';sub=$script:H1TPlanProcessor;setting='06cadf0e-64ed-448a-8927-ce7bf90eb35d';value=10}
    @{key='decThreshold';sub=$script:H1TPlanProcessor;setting='12a0ab44-fe28-4fa9-b3bd-4b64f44960a6';value=5}
    @{key='incTime';sub=$script:H1TPlanProcessor;setting='984cf492-3bed-4488-a8f9-4286c97bf5aa';value=1}
    @{key='decTime';sub=$script:H1TPlanProcessor;setting='d8edeb9b-95cf-4f95-a73c-b061973693c8';value=3}
    @{key='incPolicy';sub=$script:H1TPlanProcessor;setting='465e1f50-b610-473a-ab58-00d1077dc418';value=2}  # rocket: straight to the top
    @{key='decPolicy';sub=$script:H1TPlanProcessor;setting='40fbefc7-2e9d-4d25-a185-0cfd8574bac6';value=1}  # single step down
    @{key='parking';sub=$script:H1TPlanProcessor;setting='0cc5b647-c1df-4637-891a-dec35c318583';value=100}  # all cores unparked
    @{key='usb';sub='2a737441-1930-4402-8d77-b2bebba308a3';setting='48e6b7a6-50f5-4782-a5d4-53bb8f07e226';value=0}
    @{key='pcie';sub='501a4d13-42af-4429-9fd1-a8218c268e20';setting='ee12f906-d277-404b-b6da-e5fa1a576df5';value=0}
    @{key='wifi';sub='19cbb8fa-5279-450e-9fac-8a3d5fedd0c1';setting='12bbebe6-58d6-4636-95bb-3217ef867c1a';value=0}  # maximum performance
    @{key='sleep';sub='238c9fa8-0aad-41ed-83f4-97be242c8f20';setting='29f6c1db-86da-48c5-9fdb-f2b67b1f44da';value=0}
    @{key='disk';sub='0012ee47-9041-4b5d-9b77-535fba8b1442';setting='6738e2c4-e8a5-4a42-b16a-e040e769756e';value=0}
)
# Core parking is wanted on X3D CPUs with two chiplets (games stay on the large-cache cores) and on CPUs with
# performance and efficiency cores (Windows places the load itself): there the plan keeps the copied value.
function Test-OptimizationKeepParking {
    $cpu=Get-OptimizationCpuLayout
    ($cpu.efficiencyClasses -gt 0) -or ($cpu.name -match 'X3D' -and $cpu.lastLevelCaches -gt 1)
}
# The user's own plan: the active one, or while the H1T plan is active, the plan it was copied from (from its
# backup). The power tweaks of the other cards keep working on that plan.
function Get-OptimizationPlanBase {
    $active=Get-PowerState
    if ($active -ne $script:H1TPlanGuid) {return $active}
    try {
        $state=Get-Content -LiteralPath (Join-Path $script:PerformanceStateDirectory 'windows.power.h1t.json') -Raw -ErrorAction Stop | ConvertFrom-Json
        $before=[string]@($state.entries)[0].before.value
        if ($state.status -in @('applied','pending') -and $before -cmatch '^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$' -and $before -ne $script:H1TPlanGuid) {return $before}
    } catch { # No readable backup: the active plan is all there is.
    }
    return $active
}
function New-OptimizationH1TPlan {
    $base=Get-PowerState
    if ($base -eq $script:H1TPlanGuid) {return}
    # A copy left over from an interrupted run is replaced by a fresh one.
    if (Test-OptimizationPlanExists $script:H1TPlanGuid) {$null=Invoke-PowerCfg @('/delete',$script:H1TPlanGuid)}
    $null=Invoke-PowerCfg @('/duplicatescheme',$base,$script:H1TPlanGuid)
    try {
        $null=Invoke-PowerCfg @('/changename',$script:H1TPlanGuid,$script:H1TPlanName)
        $keepParking=Test-OptimizationKeepParking
        foreach ($s in $script:H1TPlanSettings) {
            if ($s.key -eq 'parking' -and $keepParking) {continue}
            # Settings this PC does not have are left out.
            if ($null -eq (Read-OptimizationPowerIndex $script:H1TPlanGuid $s.sub $s.setting)) {continue}
            Write-OptimizationPowerIndex $script:H1TPlanGuid $s.sub $s.setting $s.value
            if ((Read-OptimizationPowerIndex $script:H1TPlanGuid $s.sub $s.setting) -ne $s.value) {throw 'power_setting_write_failed'}
        }
        Set-OptimizationActivePlan $script:H1TPlanGuid
    } catch {
        $failure=$_
        try {
            if ((Get-PowerState) -eq $script:H1TPlanGuid) {Set-OptimizationActivePlan $base}
            $null=Invoke-PowerCfg @('/delete',$script:H1TPlanGuid)
        } catch { # The copy stays inactive; the next apply replaces it.
        }
        throw $failure
    }
}
function Remove-OptimizationH1TPlan([string]$Scheme) {
    if ((Get-PowerState) -ne $Scheme) {
        if (-not (Test-OptimizationPlanExists $Scheme)) {throw 'power_plan_missing'}
        Set-OptimizationActivePlan $Scheme
    }
    if (Test-OptimizationPlanExists $script:H1TPlanGuid) {$null=Invoke-PowerCfg @('/delete',$script:H1TPlanGuid)}
}
function Get-OptimizationRegistryValue($Definition) {
    $hive=[Microsoft.Win32.RegistryKey]::OpenBaseKey($Definition.hive,'Registry64');$key=$null
    try {
        $key=$hive.OpenSubKey($Definition.path,$false)
        if ($null -eq $key -or $Definition.name -notin @($key.GetValueNames())) {return [pscustomobject]@{exists=$false;kind=$null;value=$null}}
        $kind=$key.GetValueKind($Definition.name).ToString();$value=$key.GetValue($Definition.name)
        if ($kind -eq 'DWord') {$value=[long]$value -band 4294967295L}
        [pscustomobject]@{exists=$true;kind=$kind;value=$value}
    } finally {if ($key) {$key.Dispose()};$hive.Dispose()}
}
function Set-OptimizationRegistryValue($Definition,$Value) {
    $hive=[Microsoft.Win32.RegistryKey]::OpenBaseKey($Definition.hive,'Registry64');$key=$null
    try {
        if ($Value.exists) {
            $key=$hive.CreateSubKey($Definition.path)
            $data=$Value.value
            if ($Value.kind -eq 'DWord') {$data=[BitConverter]::ToInt32([BitConverter]::GetBytes([uint32]$Value.value),0)}
            $key.SetValue($Definition.name,$data,[Microsoft.Win32.RegistryValueKind]::$($Value.kind))
        } else {
            $key=$hive.OpenSubKey($Definition.path,$true)
            if ($key) {$key.DeleteValue($Definition.name,$false)}
        }
        if ($key) {$key.Flush()}
    } finally {if ($key) {$key.Dispose()};$hive.Dispose()}
}
# Windows graphics preference per program (Settings > Display > Graphics): one REG_SZ per exe path, e.g.
# "GpuPreference=2;" (2 = high performance). Other parts of the same value (SwapEffectUpgradeEnable=...) are kept.
function Get-OptimizationFiveMRoot {
    $command=Get-OptimizationRegistryValue @{hive='CurrentUser';path='Software\Classes\fivem\shell\open\command';name=''}
    # Handler command: "C:\...\FiveM.exe" "%1"
    $text=if ($command.exists -and @('String','ExpandString') -contains [string]$command.kind) {[string]$command.value} else {''}
    $found=[regex]::Match($text,'^\s*"?([A-Za-z]:\\[^"]*?)\\FiveM\.exe',[Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($found.Success) {
        $root=$found.Groups[1].Value
        if ([IO.File]::Exists([IO.Path]::Combine($root,'FiveM.exe'))) {return $root}
    }
    $root=Join-Path $env:LOCALAPPDATA 'FiveM'
    if ([IO.File]::Exists([IO.Path]::Combine($root,'FiveM.exe'))) {return $root}
    throw 'fivem_not_found'
}
function Get-OptimizationGpuDefinition($D) {
    if ($D.exe -notmatch '^FiveM(_b[0-9]{4})?(_GTAProcess)?\.exe$') {throw 'invalid_optimization_field'}
    $root=Get-OptimizationFiveMRoot
    $exe=if ($D.exe -eq 'FiveM.exe') {[IO.Path]::Combine($root,'FiveM.exe')} else {[IO.Path]::Combine($root,'FiveM.app\data\cache\subprocess\'+$D.exe)}
    @{hive='CurrentUser';path='Software\Microsoft\DirectX\UserGpuPreferences';name=$exe}
}
function Get-OptimizationGpuParts($Current) {
    $parts=[Collections.Generic.List[string]]::new()
    if ($Current.exists) {foreach ($p in ([string]$Current.value).Split(';')) {if ($p.Trim()) {$parts.Add($p.Trim())}}}
    return ,$parts
}
function Get-OptimizationGpuValue($Current,[bool]$High) {
    $parts=Get-OptimizationGpuParts $Current
    $at=-1
    for ($i=0;$i -lt $parts.Count;$i++) {if ($parts[$i] -like 'GpuPreference=*') {$at=$i}}
    if ($High) {if ($at -ge 0) {$parts[$at]='GpuPreference=2'} else {$parts.Add('GpuPreference=2')}}
    elseif ($at -ge 0) {$parts.RemoveAt($at)}
    if ($parts.Count -eq 0) {return [pscustomobject]@{exists=$false;kind=$null;value=$null}}
    [pscustomobject]@{exists=$true;kind='String';value=(($parts -join ';')+';')}
}
function Get-OptimizationHiberDefinition([string]$Name) {
    @{hive='LocalMachine';path='SYSTEM\CurrentControlSet\Control\Power';name=$Name}
}
function New-OptimizationServiceController([string]$Name) {
    [ServiceProcess.ServiceController]::new($Name)
}
function Get-OptimizationNativeValue($D) {
    switch ($D.adapter) {
        {$_ -in @('ifreg','dns','qos')} {return Get-NetworkNativeValue $D}
        'gpupref' {return Get-OptimizationRegistryValue (Get-OptimizationGpuDefinition $D)}
        'service' {
            $service=Get-SafeModeService $D.service
            if (-not $service.exists) {throw 'optional_component_missing'}
            if ($service.state -notin @('Running','Stopped','Paused')) {throw 'service_transition_in_progress'}
            if ($D.part -eq 'start') {
                $start=switch ($service.startMode) {'Automatic' {2} 'Manual' {3} 'Disabled' {4} default {throw 'unsupported_optimization_value'}}
                $delayed=Get-OptimizationRegistryValue @{hive='LocalMachine';path=('SYSTEM\CurrentControlSet\Services\'+$D.service);name='DelayedAutoStart'}
                $delay='x'
                if ($delayed.exists) {
                    if ($delayed.kind -ne 'DWord' -or $delayed.value -notin @(0,1)) {throw 'unsupported_optimization_value'}
                    $delay=[string]$delayed.value
                }
                $value="$start|$delay"
            } else {$value=switch ($service.state) {'Stopped' {0} 'Running' {1} 'Paused' {2}}}
            return [pscustomobject]@{exists=$true;kind=$D.kind;value=$value}
        }
        'task' {
            $tasks=@()
            try {$tasks=@(Get-ScheduledTask -TaskPath $D.path -TaskName $D.name -ErrorAction Stop)}
            catch {if ($_.CategoryInfo.Category -ne 'ObjectNotFound') {throw}}
            if ($tasks.Count -eq 0) {return [pscustomobject]@{exists=$false;kind=$null;value=$null}}
            if ($tasks.Count -ne 1) {throw 'task_state_unavailable'}
            return [pscustomobject]@{exists=$true;kind='DWord';value=[int][bool]$tasks[0].Settings.Enabled}
        }
        'power' {
            # Always the user's own plan, also while the H1T plan is active.
            $scheme=Get-OptimizationPlanBase
            $index=Read-OptimizationPowerIndex $scheme $D.subgroup $D.setting
            if ($null -eq $index) {throw 'power_setting_unavailable'}
            return [pscustomobject]@{exists=$true;kind='Power';value=($scheme+'|'+$index)}
        }
        'powerplan' {return [pscustomobject]@{exists=$true;kind='PowerPlan';value=(Get-PowerState)}}
        'hibernate' {
            Initialize-OptimizationPowerApi
            $parts=@([string][int][Tweaker.PowerSettings]::HiberFilePresent())
            foreach ($name in @('HibernateEnabled','HiberFileType','HiberFileSizePercent')) {
                $v=Get-OptimizationRegistryValue (Get-OptimizationHiberDefinition $name)
                if ($v.exists) {
                    if ($v.kind -ne 'DWord' -or $v.value -gt 100) {throw 'unsupported_optimization_value'}
                    $parts += [string]$v.value
                } else {$parts += 'x'}
            }
            if ($parts[0] -eq '1' -and $parts[2] -notin @('1','2')) {throw 'unsupported_optimization_value'}
            return [pscustomobject]@{exists=$true;kind='Hibernate';value=($parts -join '|')}
        }
        default {throw 'invalid_optimization_field'}
    }
}
function Get-OptimizationNativeTarget($D,$Current) {
    if ($D.adapter -in @('ifreg','dns','qos')) {return Get-NetworkNativeTarget $D $Current}
    if ($D.adapter -eq 'task' -and -not $Current.exists) {return $Current}
    if ($D.adapter -eq 'gpupref') {return Get-OptimizationGpuValue $Current $true}
    if ($D.adapter -eq 'powerplan') {return [pscustomobject]@{exists=$true;kind='PowerPlan';value=$script:H1TPlanGuid}}
    $value=$D.target
    switch ($D.kind) {
        'ServiceStart' {$value=([string]$D.target+'|'+$Current.value.Split('|')[1])}
        'Power' {$value=($Current.value.Split('|')[0]+'|'+$D.target)}
        'Hibernate' {$p=$Current.value.Split('|');$value='0|0|'+$p[2]+'|'+$p[3]}
    }
    [pscustomobject]@{exists=$true;kind=$D.kind;value=$value}
}
function Set-OptimizationNativeValue($D,$Value) {
    switch ($D.adapter) {
        {$_ -in @('ifreg','dns','qos')} {Set-NetworkNativeValue $D $Value}
        'gpupref' {Set-OptimizationRegistryValue (Get-OptimizationGpuDefinition $D) $Value}
        'service' {
            # Critical services are never members of this fixed adapter allowlist.
            $protected=@((Get-SafeModePolicy | Where-Object critical).name)
            if ($D.service -in $protected) {throw 'safemode_protects_service'}
            $disables=($D.part -eq 'start' -and $Value.value.StartsWith('4|')) -or ($D.part -eq 'running' -and $Value.value -ne 1)
            if ($disables -and (Read-SafeModeState).enabled) {throw 'safemode_protects_service'}
            if ($D.part -eq 'start') {
                $parts=$Value.value.Split('|');$mode=switch ($parts[0]) {'2' {'Automatic'} '3' {'Manual'} '4' {'Disabled'}}
                Set-Service -Name $D.service -StartupType $mode -ErrorAction Stop
                $delay=[pscustomobject]@{exists=($parts[1] -ne 'x');kind=$null;value=$null}
                if ($delay.exists) {$delay.kind='DWord';$delay.value=[int]$parts[1]}
                Set-OptimizationRegistryValue @{hive='LocalMachine';path=('SYSTEM\CurrentControlSet\Services\'+$D.service);name='DelayedAutoStart'} $delay
            } else {
                $controller=New-OptimizationServiceController $D.service
                try {
                    $controller.Refresh()
                    if ($Value.value -eq 0) {
                        if (@($controller.DependentServices | Where-Object Status -ne Stopped).Count -gt 0) {throw 'service_has_running_dependents'}
                        $controller.Stop();$target='Stopped'
                    } else {
                        if ($controller.Status -eq 'Stopped') {$controller.Start()}
                        elseif ($controller.Status -eq 'Paused') {$controller.Continue()}
                        $controller.WaitForStatus('Running',[TimeSpan]::FromSeconds(20));$target='Running'
                        if ($Value.value -eq 2) {$controller.Pause();$target='Paused'}
                    }
                    $controller.WaitForStatus($target,[TimeSpan]::FromSeconds(20))
                } finally {$controller.Dispose()}
            }
        }
        'task' {
            if (-not $Value.exists) {throw 'optional_component_missing'}
            if ($Value.value -eq 1) {$null=Enable-ScheduledTask -TaskPath $D.path -TaskName $D.name -ErrorAction Stop}
            else {$null=Disable-ScheduledTask -TaskPath $D.path -TaskName $D.name -ErrorAction Stop}
        }
        'power' {
            $parts=$Value.value.Split('|');$scheme=$parts[0]
            if ((Get-OptimizationPlanBase) -ne $scheme) {throw 'power_plan_changed'}
            Write-OptimizationPowerIndex $scheme $D.subgroup $D.setting ([long]$parts[1])
            # While the H1T plan is active, a setting it does not tune itself is written there too, so it works now.
            $active=Get-PowerState
            if ($active -ne $scheme -and $D.setting -notin @($script:H1TPlanSettings | ForEach-Object {$_.setting})) {
                Write-OptimizationPowerIndex $active $D.subgroup $D.setting ([long]$parts[1])
            }
            Set-OptimizationActivePlan $active
        }
        'powerplan' {
            if ($Value.value -eq $script:H1TPlanGuid) {New-OptimizationH1TPlan} else {Remove-OptimizationH1TPlan $Value.value}
        }
        'hibernate' {
            $p=$Value.value.Split('|')
            if ($p[0] -eq '0') {$null=Invoke-PowerCfg @('/hibernate','off')}
            else {
                $null=Invoke-PowerCfg @('/hibernate','on')
                if ($p[2] -eq '1') {$null=Invoke-PowerCfg @('/hibernate','/type','reduced')}
                elseif ($p[2] -eq '2') {$null=Invoke-PowerCfg @('/hibernate','/type','full')}
                if ($p[3] -ne 'x' -and [int]$p[3] -gt 0) {$null=Invoke-PowerCfg @('/hibernate','/size',$p[3])}
            }
            # Restore presence as well as values, including default-size metadata.
            $i=1
            foreach ($name in @('HibernateEnabled','HiberFileType','HiberFileSizePercent')) {
                $v=[pscustomobject]@{exists=($p[$i] -ne 'x');kind=$null;value=$null}
                if ($v.exists) {$v.kind='DWord';$v.value=[int]$p[$i]}
                Set-OptimizationRegistryValue (Get-OptimizationHiberDefinition $name) $v
                $i++
            }
        }
        default {throw 'invalid_optimization_field'}
    }
}
