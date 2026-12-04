#Requires -Version 7.0
<#
Verify on develop, minimal in time, resources and cost (the owner's rule of 2026-12-04). On Linux, every check that
runs there: the plan, the runner's own fault probes, the Python, TypeScript and Rust unit tests, the type check, the
design checks (imago-check, sigrid-check) and the Rust format. On Windows only cargo clippy
on the whole workspace, for the code that compiles only there (shinatama-engine, the CLI, the desktop). No browser, no
window and no build of the program: the release builds it, and checks the Windows dependency inventory
(scripts/dependencies.py check) before it. No agent, account or model request is started.
#>
[CmdletBinding()]
param([ValidateRange(1, 180)][int]$TimeoutMinutes = 25)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$reportDirectory = Join-Path $workspaceRoot '.verification'
$logDirectory = Join-Path $reportDirectory 'logs'
[void](New-Item -ItemType Directory -Path $logDirectory -Force)
$checks = [Collections.Generic.List[object]]::new()
$deadline = [DateTime]::UtcNow.AddMinutes($TimeoutMinutes)
$previousBuildJobs = $env:CARGO_BUILD_JOBS
# One compile job on a developer's machine, which is in use meanwhile; a CI runner (CI is set) uses all its cores.
if (-not $env:CARGO_BUILD_JOBS -and -not $env:CI) { $env:CARGO_BUILD_JOBS = '1' }
$report = [ordered]@{
    schema_version = 1
    scope = 'Verify on develop: the checks that run on Linux, and clippy on Windows; not release certification'
    status = 'running'
    started_at = [DateTime]::UtcNow.ToString('o')
    tools = [ordered]@{}
    checks = $checks
    limitations = @(
        'Remote GitHub execution is separate evidence from a local run.'
        'P14, release signing/install, sidecar and complete X3/X4/X5 gates remain open; TL1 has separate real-agent Windows evidence.'
        'No claim is made for macOS or Linux; Daodan remains deferred.'
        'Not run here: the Rust tests of shinatama-engine, the CLI and the desktop, which compile only on Windows, and the native probes (apps/desktop/tests/native).'
        'The Windows dependency inventory (scripts/dependencies.py check) runs in the release, before the build.'
    )
}

. (Join-Path $PSScriptRoot 'check-process.ps1')

# Every check after the dependency install runs even when an earlier one failed, and the run fails at the
# end with all of them: a failing documentation check stopped every run in its first minute, so no run said
# whether the code builds and its tests pass. A check that needs the output of one that did not pass is
# reported as skipped.
$notPassed = [Collections.Generic.HashSet[string]]::new()
function Invoke-Verification {
    param([string]$Name, [string]$Executable, [string[]]$Arguments, [string[]]$Needs = @(), [int]$TimeoutSeconds = 900)
    $missing = @($Needs | Where-Object { $notPassed.Contains($_) })
    if ($missing.Count) {
        Write-Host "[$Name] skipped: needs $($missing -join ', ')"
        [void]$checks.Add([ordered]@{ name = $Name; status = 'skipped'; exit_code = $null; seconds = 0 })
        [void]$notPassed.Add($Name)
        return
    }
    try { Invoke-Check $Name $Executable $Arguments $TimeoutSeconds }
    catch {
        [void]$notPassed.Add($Name)
        Write-Host "FAIL: $($_.Exception.Message)"
    }
}

Push-Location $workspaceRoot
try {
    $tools = if ($IsWindows) { @('cargo', 'rustc', 'git') } else { @('node', 'npm', 'cargo', 'rustc', 'python', 'git') }
    foreach ($tool in $tools) { [void](Get-Command $tool -ErrorAction Stop) }
    $rustVersion = (& rustc --version).Trim()
    if ($rustVersion -notmatch '^rustc 1\.99\.1 ') { throw "Expected pinned Rust 1.99.1, found $rustVersion" }
    $report.tools = [ordered]@{
        os = [Runtime.InteropServices.RuntimeInformation]::OSDescription
        powershell = $PSVersionTable.PSVersion.ToString()
        rustc = $rustVersion
        cargo = (& cargo --version).Trim()
    }
    $report.source_commit = (& git rev-parse HEAD).Trim()
    $report.source_dirty = -not [string]::IsNullOrWhiteSpace((& git status --porcelain | Out-String))
    if ($IsWindows) {
        # A Windows Server runner signs in an administrator: what the build scripts create belongs to the user, as on a desktop.
        Set-NewFileOwnerToUser
        # The desktop with custom-protocol embeds apps/desktop/dist, which only the release builds: clippy needs the folder alone.
        [void](New-Item -ItemType Directory -Path (Join-Path $workspaceRoot 'apps/desktop/dist') -Force)
        # A whole-workspace compile from nothing takes longer than the 15 minutes of the other checks.
        Invoke-Verification 'rust-clippy' 'cargo' @('clippy', '--locked', '--workspace', '--all-targets', '--features', 'custom-protocol', '--', '-D', 'warnings') -TimeoutSeconds 3600
    } else {
        $nodeVersion = (& node --version).Trim()
        # The major of .node-version, the Node the release builds with (node-version 24 of the suite's workflows).
        $expectedNode = 'v' + ((Get-Content -LiteralPath '.node-version' -Raw).Trim() -split '\.')[0] + '.'
        if (-not $nodeVersion.StartsWith($expectedNode)) { throw "Expected Node ${expectedNode}x, found $nodeVersion" }
        $report.tools.node = $nodeVersion
        $report.tools.npm = (& npm --version).Trim()
        $report.tools.python = (& python --version).Trim()
        # Dependency restoration is explicit; no audit/update/catalog call is part of it.
        # Without the dependencies nothing else can run: this one still stops the run.
        Invoke-Check 'npm-install' 'npm' @('ci', '--no-audit', '--no-fund')
        Invoke-Verification 'plan' 'python' @('scripts/implementation.py', 'validate')
        Invoke-Verification 'runner-tests' 'pwsh' @('-NoProfile', '-File', 'scripts/test_verify.ps1')
        Invoke-Verification 'python-tests' 'python' @('-m', 'unittest', 'discover', '-s', 'scripts', '-p', 'test_*.py')
        Invoke-Verification 'frontend-tests' 'npm' @('test')
        Invoke-Verification 'frontend-types' 'node' @('node_modules/typescript/bin/tsc', '--noEmit')
        # Imago's canon: the names, values, keys and files the design file asks of an app (the "imago" block of
        # package.json says where they are). A finding fails the run. Then Sigrid's, with the rule own-class
        # (sigrid-check.config.json): no class, style or stylesheet of the app's own.
        Invoke-Verification 'imago-check' 'node' @('node_modules/@acaprino/imago/scripts/check/cli.mjs')
        Invoke-Verification 'sigrid-check' 'node' @('node_modules/@acaprino/sigrid/bin/sigrid-check.mjs', 'apps/desktop/src')
        Invoke-Verification 'rust-format' 'cargo' @('fmt', '--all', '--check')
        # Every crate that compiles on Linux, every test binary, so one failing target does not hide the others. The engine,
        # the CLI and the desktop compile only on Windows (clippy there); a test that needs Windows is #[cfg(windows)].
        # an_observer_that_fails_says_why (cfg(unix)) is left out: on Linux the end of the process can come before its
        # error line is read, one run in five.
        # shinatama-projects runs after them, one test at a time: on Linux a git child forked by one of its tests keeps the
        # projects lock's file open until it execs, so the lock is not yet free for the next selection (Windows has no fork).
        Invoke-Verification 'rust-tests' 'cargo' @('test', '--locked', '--workspace', '--all-targets', '--exclude', 'shinatama-engine', '--exclude', 'shinatama-cli', '--exclude', 'shinatama-desktop', '--exclude', 'shinatama-projects', '--no-fail-fast', '--', '--skip', 'an_observer_that_fails_says_why') -TimeoutSeconds 3600
        Invoke-Verification 'rust-tests-projects' 'cargo' @('test', '--locked', '-p', 'shinatama-projects', '--all-targets', '--no-fail-fast', '--', '--test-threads=1')
    }
    if ($notPassed.Count) {
        throw "Checks that did not pass: $(@($checks | Where-Object { $_.status -ne 'passed' } | ForEach-Object { "$($_.name) ($($_.status))" }) -join ', ')"
    }
    $report.status = 'passed'
    Write-Host 'PASS: verification completed. Report: .verification/verification.json'
} catch {
    $report.status = 'failed'
    Write-Host "FAIL: $($_.Exception.Message)"
    exit 1
} finally {
    $report.finished_at = [DateTime]::UtcNow.ToString('o')
    $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $reportDirectory 'verification.json') -Encoding utf8NoBOM
    $env:CARGO_BUILD_JOBS = $previousBuildJobs
    Pop-Location
}
