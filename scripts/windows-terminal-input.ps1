param(
    [Parameter(Mandatory=$true)][string]$Receipt,
    [ValidateSet('modern-vt', 'supported-raw')][string]$Profile = 'modern-vt'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$temp = Join-Path ([IO.Path]::GetTempPath()) ('papi206-' + [guid]::NewGuid().ToString())
[IO.Directory]::CreateDirectory($temp) | Out-Null
$transcript = Join-Path $temp 'protocol.txt'
$pipe = 'papi206-' + [guid]::NewGuid().ToString()
$bash = 'C:\Program Files\Git\bin\bash.exe'
$node = (Get-Command node.exe -ErrorAction Stop).Source
$rawProfile = $Profile -eq 'supported-raw'
$nodeSource = if ($rawProfile) { 'ccba1a1cc89fa57ef231ec74cf78baaf5e477621' } else { '5754ee62fba28312a5b045b28c8007c12431b04e' }
$expectedNode = if ($rawProfile) { 'v22.12.0' } else { 'v22.24.0' }
$quarantine = $null
$packageRoot = Join-Path $root 'node_modules/koffi'
$isolated = $false
$runStarted = $false
$primaryFailure = $null
$restoreFailure = $null
$manifestBefore = $null
$probeBefore = $null
function Get-HelperProbe {
    $probe = @'
const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const load = createRequire(path.resolve(process.argv[1]));
const nativeBinding = load.resolve('@rolldown/binding-win32-x64-msvc');
const searchPaths = load.resolve.paths('koffi');
try {
    const entry = load.resolve('koffi');
    const metadata = load.resolve('koffi/package.json');
    const version = load('koffi/package.json').version;
    load('koffi');
    console.log(JSON.stringify({ available: true, entry, packageRoot: fs.realpathSync(path.dirname(metadata)), version, nativeBinding, searchPaths }));
} catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    console.log(JSON.stringify({ available: false, code: error.code, error: error.message, nativeBinding, searchPaths }));
}
'@
    $process = [Diagnostics.Process]::new()
    $process.StartInfo.FileName = $node
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardInput = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    foreach ($argument in @('-e', $probe, (Join-Path $root 'packages/tui/test/fixtures/windows-console-input.ts'))) {
        $process.StartInfo.ArgumentList.Add($argument)
    }
    $started = $false
    $probeFailure = $null
    $probeCleanupFailure = $null
    $result = $null
    try {
        if (!$process.Start()) { throw 'Optional helper probe did not start' }
        $started = $true
        $process.StandardInput.Close()
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if (!$process.WaitForExit(5000)) { throw 'Optional helper probe exceeded its failure bound' }
        if (!$stdout.Wait(5000) -or !$stderr.Wait(5000)) { throw 'Optional helper probe output did not close' }
        if ($process.ExitCode -ne 0) { throw ('Optional helper probe exit ' + $process.ExitCode + ': ' + $stderr.GetAwaiter().GetResult()) }
        $result = $stdout.GetAwaiter().GetResult() | ConvertFrom-Json
        if ($result.available -isnot [bool] -or $result.nativeBinding -isnot [string] -or $result.searchPaths -isnot [array]) { throw 'Invalid optional helper probe JSON' }
    } catch {
        $probeFailure = $_
    } finally {
        try {
            if ($started -and !$process.HasExited) {
                $process.Kill($true)
                if (!$process.WaitForExit(5000)) { throw 'Owned optional helper probe cleanup unconfirmed' }
            }
        } catch { $probeCleanupFailure = $_ }
        finally { $process.Dispose() }
    }
    if ($probeCleanupFailure) { $report.probeCleanupError = $probeCleanupFailure.Exception.ToString() }
    if ($probeFailure) { throw $probeFailure }
    if ($probeCleanupFailure) { throw $probeCleanupFailure }
    return $result
}
function Get-PackageManifest([string]$directory) {
    $items = @(Get-ChildItem -LiteralPath $directory -Recurse -Force | Sort-Object FullName)
    $entries = @($items | ForEach-Object {
        if ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Optional package contains a reparse point' }
        $relative = [IO.Path]::GetRelativePath($directory, $_.FullName).Replace('\', '/')
        if ($_.PSIsContainer) { 'D ' + $relative }
        else { 'F ' + $relative + ' ' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
    })
    $text = $entries -join "`n"
    return @{ text = $text; entries = $entries.Count; sha256 = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($text))).ToLowerInvariant() }
}
$report = [ordered]@{
    profile = $Profile
    phase = 'setup'
    optionalDependencyProvisioning = if ($rawProfile) { @{ state = 'not-started'; restoration = 'not-needed' } } else { $null }
    classification = if ($rawProfile) { 'provisioned declared-supported RAW console-record equivalent; not natural-machine or GUI clipboard capture' } else { 'source-backed console-input equivalent; not GUI clipboard capture' }
    rawSupportedHostEvidence = $false
    allAcceptanceCriteriaComplete = $false
    source = (& git -C $root rev-parse HEAD)
    image = $env:ImageVersion
    os = [Environment]::OSVersion.VersionString
    conhost = (Get-Item "$env:SystemRoot\System32\conhost.exe").VersionInfo.FileVersion
    bash = (& $bash --version | Select-Object -First 1)
    git = (& git --version)
    node = (& $node --version)
    sources = @(
        'https://github.com/microsoft/terminal/blob/f88b209f1e57e1d8ca35977260c3cddacccaeb31/src/interactivity/win32/Clipboard.cpp',
        'https://github.com/microsoft/terminal/blob/f88b209f1e57e1d8ca35977260c3cddacccaeb31/src/interactivity/base/EventSynthesis.cpp',
        "https://github.com/nodejs/node/blob/$nodeSource/src/tty_wrap.cc",
        "https://github.com/nodejs/node/blob/$nodeSource/deps/uv/src/win/tty.c"
    )
    limits = 'Restricted benign ASCII record mapping; optional absence is intentionally provisioned for supported-raw, not a natural-machine capture. Not exact OS conhost build provenance, GUI clipboard, mintty, WSL, Unicode/layout or universal chunking proof.'
    hashes = @{}
    passed = $false
}
foreach ($path in @('packages/tui/src/terminal.ts', 'packages/tui/src/stdin-buffer.ts', 'packages/tui/src/components/editor.ts', 'packages/tui/test/terminal.test.ts', 'packages/tui/test/fixtures/windows-console-input.ts', 'packages/tui/test/fixtures/windows-console-input-capture.ts', 'scripts/windows-terminal-input.ps1', 'package-lock.json')) {
    $report.hashes[$path] = (Get-FileHash (Join-Path $root $path) -Algorithm SHA256).Hash.ToLowerInvariant()
}
$nativeSource = @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class WindowsTerminalInput
{
    [StructLayout(LayoutKind.Sequential)] struct Security { public int length; public IntPtr descriptor; [MarshalAs(UnmanagedType.Bool)] public bool inherit; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Startup {
        public int size; public string reserved, desktop, title; public int x, y, width, height, charsX, charsY, fill, flags;
        public short show, reservedSize; public IntPtr reservedData, stdin, stdout, stderr;
    }
    [StructLayout(LayoutKind.Sequential)] struct ProcessInfo { public IntPtr process, thread; public uint pid, tid; }
    [StructLayout(LayoutKind.Explicit, Size = 20, CharSet = CharSet.Unicode)] struct Input {
        [FieldOffset(0)] public short type;
        [FieldOffset(4)] public int down;
        [FieldOffset(8)] public ushort repeat;
        [FieldOffset(10)] public ushort vk;
        [FieldOffset(12)] public ushort scan;
        [FieldOffset(14)] public char character;
        [FieldOffset(16)] public uint modifiers;
    }
    [StructLayout(LayoutKind.Sequential)] struct BasicLimits {
        public long processTime, jobTime; public uint flags; public UIntPtr minimum, maximum;
        public uint activeProcesses; public UIntPtr affinity; public uint priority, scheduling;
    }
    [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong readOps, writeOps, otherOps, readBytes, writeBytes, otherBytes; }
    [StructLayout(LayoutKind.Sequential)] struct Limits {
        public BasicLimits basic; public IoCounters io; public UIntPtr processMemory, jobMemory, peakProcessMemory, peakJobMemory;
    }
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AllocConsole();
    [DllImport("kernel32.dll")] static extern bool FreeConsole();
    [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int id);
    [DllImport("kernel32.dll")] static extern bool SetStdHandle(int id, IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileW(string path, uint access, uint share, ref Security security, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool ReadConsoleOutputCharacterW(IntPtr handle, StringBuilder text, uint length, int coordinate, out uint read);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetConsoleMode(IntPtr handle, out uint mode);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string app, StringBuilder command, IntPtr processSecurity, IntPtr threadSecurity, bool inherit, uint flags, IntPtr environment, string cwd, ref Startup startup, out ProcessInfo process);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool WriteConsoleInputW(IntPtr handle, Input[] input, uint length, out uint written);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateJobObjectW(IntPtr security, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int infoClass, ref Limits limits, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr process, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern short VkKeyScanW(char character);
    [DllImport("user32.dll")] static extern uint MapVirtualKeyW(uint code, uint type);

    static void Check(bool value) { if (!value) throw new Win32Exception(Marshal.GetLastWin32Error()); }
    static bool Valid(IntPtr handle) { return handle != IntPtr.Zero && handle != new IntPtr(-1); }

    public static void Run(string bash, string launcher, string root, string pipe, string transcript, bool rawProfile)
    {
        var lines = new List<string>();
        IntPtr input = IntPtr.Zero, output = IntPtr.Zero, job = IntPtr.Zero;
        var process = new ProcessInfo();
        var previousIn = GetStdHandle(-10); var previousOut = GetStdHandle(-11); var previousError = GetStdHandle(-12);
        bool allocated = false, marker = false;
        try {
            using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            using var server = new NamedPipeServerStream(pipe, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
            FreeConsole();
            Check(AllocConsole()); allocated = true;
            var security = new Security { length = Marshal.SizeOf<Security>(), inherit = true };
            input = CreateFileW("CONIN$", 0xC0000000, 3, ref security, 3, 0, IntPtr.Zero);
            output = CreateFileW("CONOUT$", 0xC0000000, 3, ref security, 3, 0, IntPtr.Zero);
            Check(Valid(input) && Valid(output));
            job = CreateJobObjectW(IntPtr.Zero, null); Check(Valid(job));
            var limits = new Limits(); limits.basic.flags = 0x2000;
            Check(SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf<Limits>()));
            var startup = new Startup { size = Marshal.SizeOf<Startup>(), flags = 0x100, stdin = input, stdout = output, stderr = output };
            Check(CreateProcessW(bash, new StringBuilder("\"" + bash + "\" --noprofile --norc \"" + launcher + "\""), IntPtr.Zero, IntPtr.Zero, true, 4, IntPtr.Zero, root, ref startup, out process));
            Check(AssignProcessToJobObject(job, process.process));
            Check(ResumeThread(process.thread) != uint.MaxValue);
            server.WaitForConnectionAsync(deadline.Token).GetAwaiter().GetResult();
            using var reader = new StreamReader(server, new UTF8Encoding(false), false, 4096, true);
            bool done = false, ready = false; int total = 0;
            while (!done) {
                var line = reader.ReadLineAsync(deadline.Token).AsTask().GetAwaiter().GetResult();
                if (line == null) throw new IOException("Fixture disconnected before DONE");
                total += line.Length;
                if (total > 1024 * 1024) throw new IOException("Receipt exceeded 1 MiB");
                lines.Add(line);
                if (line.StartsWith("READY ", StringComparison.Ordinal)) {
                    if (ready) throw new IOException("Duplicate fixture READY");
                    ready = true;
                    Check(GetConsoleMode(input, out var inputMode)); Check(GetConsoleMode(output, out var outputMode));
                    lines.Add("INPUT_MODE " + inputMode); lines.Add("OUTPUT_MODE " + outputMode);
                    if (rawProfile) {
                        if (inputMode != 8) throw new IOException("Normal supported RAW input mode was not established; never force flags");
                    } else if ((inputMode & 0x200) == 0) throw new IOException("Normal production VT input mode was not established");
                } else if (line.StartsWith("INJECT ", StringComparison.Ordinal)) {
                    if (!ready) throw new IOException("Input requested before startup READY");
                    var text = Encoding.UTF8.GetString(Convert.FromBase64String(line.Substring(7)));
                    if (text.Length == 0 || text.Length > 256) throw new IOException("Invalid benign input length");
                    var events = new List<Input>();
                    foreach (var character in text) {
                        if (character > 127) throw new IOException("Only the restricted ASCII fixture is supported");
                        if (character == '\x1b') marker = true;
                        short state = marker ? (short)0 : VkKeyScanW(character);
                        if (state == -1) throw new IOException("Fixture character has no keyboard mapping");
                        var vk = (ushort)(state & 0xff);
                        var modifiers = (uint)(((state & 0x100) != 0 ? 0x10 : 0) | ((state & 0x200) != 0 ? 8 : 0) | ((state & 0x400) != 0 ? 1 : 0));
                        var record = new Input { type = 1, down = 1, repeat = 1, vk = vk, scan = (ushort)MapVirtualKeyW(vk, 0), character = character, modifiers = modifiers };
                        events.Add(record); record.down = 0; events.Add(record);
                        lines.Add("RECORD " + (int)character + ":" + vk + ":" + record.scan + ":" + modifiers + ":down,up:repeat=1");
                        if (marker && character == '~') marker = false;
                    }
                    Check(WriteConsoleInputW(input, events.ToArray(), (uint)events.Count, out var written));
                    if (written != events.Count) throw new IOException("Partial console record write");
                } else if (line.StartsWith("FAIL ", StringComparison.Ordinal)) {
                    throw new IOException("Fixture assertion failed; see preserved FAIL receipt");
                } else if (line.StartsWith("DONE ", StringComparison.Ordinal)) {
                    done = true;
                } else if (!line.StartsWith("OBSERVED ", StringComparison.Ordinal)) {
                    throw new IOException("Unknown fixture protocol message");
                }
            }
            if (WaitForSingleObject(process.process, 5000) != 0) throw new IOException("Fixture process did not exit");
            Check(GetExitCodeProcess(process.process, out var exitCode));
            if (exitCode != 0) throw new IOException("Fixture process exit code " + exitCode);
        } finally {
            if (Valid(output)) {
                var screen = new StringBuilder(4096);
                if (ReadConsoleOutputCharacterW(output, screen, 4096, 0, out var read))
                    lines.Add("SCREEN " + Convert.ToBase64String(Encoding.UTF8.GetBytes(screen.ToString())));
            }
            var jobClosed = !Valid(job) || CloseHandle(job);
            var primaryExited = true;
            if (Valid(process.process)) {
                TerminateProcess(process.process, 1);
                primaryExited = WaitForSingleObject(process.process, 5000) == 0;
                CloseHandle(process.process);
            }
            lines.Add("CLEANUP " + (jobClosed && primaryExited ? "job-closed-primary-exited" : "unconfirmed"));
            if (Valid(process.thread)) CloseHandle(process.thread);
            if (Valid(input)) CloseHandle(input);
            if (Valid(output)) CloseHandle(output);
            if (allocated) FreeConsole();
            SetStdHandle(-10, previousIn); SetStdHandle(-11, previousOut); SetStdHandle(-12, previousError);
            File.WriteAllLines(transcript, lines, new UTF8Encoding(false));
        }
    }
}

'@
try {
    if ($report.node -ne $expectedNode) { throw "Wrong Node version for $Profile" }
    Add-Type -TypeDefinition $nativeSource
    if ($rawProfile) {
        if ($env:NODE_PATH -or $env:NODE_OPTIONS -or $env:NAPI_RS_FORCE_WASI) { throw 'Custom module/Node/WASI overrides are not the supported RAW profile' }
        $report.phase = 'optional-provisioning'
        $probeBefore = Get-HelperProbe
        if (!$probeBefore.available -or $probeBefore.packageRoot -ine [IO.Path]::GetFullPath($packageRoot)) { throw 'Expected the real root optional koffi package' }
        foreach ($directory in @($root, (Join-Path $root 'node_modules'), $packageRoot)) {
            if ((Get-Item -LiteralPath $directory).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Ambiguous optional package directory' }
        }
        $quarantine = Join-Path (Split-Path $root -Parent) ('papi206-optional-' + [guid]::NewGuid().ToString())
        if ([IO.Path]::GetPathRoot($quarantine) -ine [IO.Path]::GetPathRoot($packageRoot) -or (Test-Path -LiteralPath $quarantine)) { throw 'Optional quarantine must be unique and on the same volume' }
        if (($quarantine -split '[\\/]') -contains 'node_modules') { throw 'Quarantine cannot be inside node_modules' }
        foreach ($search in $probeBefore.searchPaths) {
            $searchRoot = [IO.Path]::GetFullPath($search).TrimEnd('\')
            if ($quarantine.Equals($searchRoot, [StringComparison]::OrdinalIgnoreCase) -or $quarantine.StartsWith($searchRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Quarantine overlaps a module search tree' }
        }
        $manifestBefore = Get-PackageManifest $packageRoot
        $report.optionalDependencyProvisioning.before = $probeBefore
        $report.optionalDependencyProvisioning.manifest = @{ sha256 = $manifestBefore.sha256; entries = $manifestBefore.entries }
        $report.optionalDependencyProvisioning.quarantine = $quarantine
        [IO.Directory]::Move($packageRoot, $quarantine)
        $isolated = $true
        $report.optionalDependencyProvisioning.state = 'isolated'
        $report.optionalDependencyProvisioning.restoration = 'unknown'
        $probeAbsent = Get-HelperProbe
        $report.optionalDependencyProvisioning.absent = $probeAbsent
        if ($probeAbsent.available -or $probeAbsent.code -ne 'MODULE_NOT_FOUND') { throw 'Optional helper is still resolvable' }
    }
    function BashQuote([string]$value) {
        if ($value.Contains("'")) { throw 'Fixture path contains unsupported quote' }
        return "'" + $value.Replace('\', '/') + "'"
    }
    $launcher = Join-Path $temp 'launch.sh'
    $launchText = "cd " + (BashQuote $root) + "`nexec " + (BashQuote $node) + " --import tsx " + (BashQuote (Join-Path $root 'packages/tui/test/fixtures/windows-console-input.ts')) + " " + (BashQuote $pipe) + " " + (BashQuote $Profile) + "`n"
    [IO.File]::WriteAllText($launcher, $launchText, [Text.UTF8Encoding]::new($false))
    $report.phase = 'console-input'
    $runStarted = $true
    [WindowsTerminalInput]::Run($bash, $launcher.Replace('\', '/'), $root, $pipe, $transcript, $rawProfile)
    $report.passed = $true
} catch {
    $primaryFailure = $_
    $report.error = $_.Exception.ToString()
    $report.failurePhase = $report.phase
} finally {
    $transcriptLines = @()
    try {
        if (Test-Path $transcript) {
            $transcriptLines = @(Get-Content $transcript)
            $report.protocol = @($transcriptLines | ForEach-Object {
                $parts = $_.Split(' ', 2)
                if ($parts[0] -in @('READY', 'OBSERVED', 'DONE', 'FAIL')) {
                    @{ kind = $parts[0]; payload = ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[1])) | ConvertFrom-Json) }
                } elseif ($parts[0] -eq 'SCREEN') {
                    @{ kind = 'SCREEN'; payload = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[1])) }
                } else { @{ kind = $parts[0]; payload = $parts[1] } }
            })
        }
    } catch {
        $report.protocolError = $_.Exception.ToString()
        $report.passed = $false
        if (!$primaryFailure) { $primaryFailure = $_ }
    }
    if ($isolated) {
        try {
            if ($runStarted -and !($transcriptLines -contains 'CLEANUP job-closed-primary-exited')) { throw 'Owned process cleanup unconfirmed; restoration is unknown' }
            if (Test-Path -LiteralPath $packageRoot) { throw 'Optional restoration destination collision' }
            [IO.Directory]::Move($quarantine, $packageRoot)
            $manifestAfter = Get-PackageManifest $packageRoot
            if ($manifestAfter.text -cne $manifestBefore.text) { throw 'Restored optional package manifest differs' }
            $report.optionalDependencyProvisioning.restoredManifest = @{ sha256 = $manifestAfter.sha256; entries = $manifestAfter.entries }
            $probeAfter = Get-HelperProbe
            $report.optionalDependencyProvisioning.after = $probeAfter
            if (!$probeAfter.available -or $probeAfter.packageRoot -cne $probeBefore.packageRoot -or $probeAfter.entry -cne $probeBefore.entry -or $probeAfter.version -cne $probeBefore.version) { throw 'Restored optional helper resolution differs' }
            $report.optionalDependencyProvisioning.restoration = 'verified'
        } catch {
            $restoreFailure = $_
            $report.restorationError = $_.Exception.ToString()
            $report.passed = $false
        }
    }
    try { Remove-Item $temp -Recurse -Force } catch {
        $report.tempCleanupError = $_.Exception.ToString()
        $report.passed = $false
        if (!$primaryFailure) { $primaryFailure = $_ }
    }
    [IO.Directory]::CreateDirectory((Split-Path ([IO.Path]::GetFullPath($Receipt)))) | Out-Null
    if ($report.passed) { $report.phase = 'complete' }
    $report | ConvertTo-Json -Depth 20 | Set-Content -Path $Receipt -Encoding utf8
}
if ($primaryFailure) { throw $primaryFailure }
if ($restoreFailure) { throw $restoreFailure }
