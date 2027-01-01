param([switch]$ApplyFirewall)

$ErrorActionPreference = 'Stop'
$ruleName = 'TheDysino-Freebox'

try {
    if ($ApplyFirewall) {
        if (-not (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue)) {
            New-NetFirewallRule -Name $ruleName -DisplayName $ruleName `
                -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8443 | Out-Null
        }
        exit 0
    }

    $arguments = '-NoProfile -File "{0}" -ApplyFirewall' -f $PSCommandPath
    $admin = Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden `
        -ArgumentList $arguments -Wait -PassThru
    exit $admin.ExitCode
} catch {
    Write-Error $_ -ErrorAction Continue
    exit 1
}
