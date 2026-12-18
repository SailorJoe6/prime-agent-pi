param([Parameter(Mandatory=$true)][string]$Receipt)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$temp = Join-Path ([IO.Path]::GetTempPath()) ('papi206-' + [guid]::NewGuid().ToString())
[IO.Directory]::CreateDirectory($temp) | Out-Null
$transcript = Join-Path $temp 'protocol.txt'
$pipe = 'papi206-' + [guid]::NewGuid().ToString()
$bash = 'C:\Program Files\Git\bin\bash.exe'
$node = (Get-Command node.exe -ErrorAction Stop).Source
$report = [ordered]@{
    classification = 'source-backed console-input equivalent; not GUI clipboard capture'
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
        'https://github.com/nodejs/node/blob/5754ee62fba28312a5b045b28c8007c12431b04e/src/tty_wrap.cc',
        'https://github.com/nodejs/node/blob/5754ee62fba28312a5b045b28c8007c12431b04e/deps/uv/src/win/tty.c'
    )
    limits = 'Restricted benign ASCII record mapping; not exact OS conhost build provenance, GUI clipboard, mintty, WSL, legacy raw mode or universal chunking proof.'
    hashes = @{}
    passed = $false
}
foreach ($path in @('packages/tui/src/terminal.ts', 'packages/tui/src/stdin-buffer.ts', 'packages/tui/src/components/editor.ts', 'packages/tui/test/terminal.test.ts', 'packages/tui/test/fixtures/windows-console-input.ts', 'scripts/windows-terminal-input.ps1', 'package-lock.json')) {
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

    public static void Run(string bash, string launcher, string root, string pipe, string transcript)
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
                    if ((inputMode & 0x200) == 0) throw new IOException("Normal production VT input mode was not established");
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
            if (Valid(job)) CloseHandle(job);
            if (Valid(process.process)) { TerminateProcess(process.process, 1); CloseHandle(process.process); }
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
    Add-Type -TypeDefinition $nativeSource
    function BashQuote([string]$value) {
        if ($value.Contains("'")) { throw 'Fixture path contains unsupported quote' }
        return "'" + $value.Replace('\', '/') + "'"
    }
    $launcher = Join-Path $temp 'launch.sh'
    $launchText = "cd " + (BashQuote $root) + "`nexec " + (BashQuote $node) + " --import tsx " + (BashQuote (Join-Path $root 'packages/tui/test/fixtures/windows-console-input.ts')) + " " + (BashQuote $pipe) + "`n"
    [IO.File]::WriteAllText($launcher, $launchText, [Text.UTF8Encoding]::new($false))
    [WindowsTerminalInput]::Run($bash, $launcher.Replace('\', '/'), $root, $pipe, $transcript)
    $report.passed = $true
} catch {
    $report.error = $_.Exception.ToString()
    throw
} finally {
    if (Test-Path $transcript) {
        $report.protocol = @(Get-Content $transcript | ForEach-Object {
            $parts = $_.Split(' ', 2)
            if ($parts[0] -in @('READY', 'OBSERVED', 'DONE', 'FAIL')) {
                @{ kind = $parts[0]; payload = ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[1])) | ConvertFrom-Json) }
            } elseif ($parts[0] -eq 'SCREEN') {
                @{ kind = 'SCREEN'; payload = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[1])) }
            } else { @{ kind = $parts[0]; payload = $parts[1] } }
        })
    }
    [IO.Directory]::CreateDirectory((Split-Path ([IO.Path]::GetFullPath($Receipt)))) | Out-Null
    $report | ConvertTo-Json -Depth 20 | Set-Content -Path $Receipt -Encoding utf8
    Remove-Item $temp -Recurse -Force
}
