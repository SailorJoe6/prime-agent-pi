"use strict";
// TEST ONLY. One Linux/Node fixture lineage; no argv, keys, tokens or whole environments.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const { syncBuiltinESMExports } = require("node:module");
const originalSpawn = cp.spawn;
const run = process.env.PAPI41_BIRTH_RUN;
const births = process.env.PAPI41_BIRTH_DIR;
const statuses = process.env.PAPI41_STATUS_DIR;
const preload = process.env.PAPI41_PRELOAD;
let statusFd, ledgerFd, me, key, seq = 0, failed = false;
function start(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
  const ticks = stat.slice(stat.lastIndexOf(")") + 2).trim().split(/\s+/)[19];
  if (!/^\d+$/.test(ticks || "")) throw new Error("bad-start");
  return `proc:${ticks}`;
}
function latch(value) {
  const bytes = Buffer.from(value + String(seq).padStart(10, "0"));
  if (bytes.length !== 11 || fs.writeSync(statusFd, bytes, 0, bytes.length, 0) !== bytes.length)
    throw new Error("latch-write");
  fs.fsyncSync(statusFd);
}
function fault() {
  failed = true;
  try { latch("2"); } catch { /* Dual-channel loss is unsupported; never claim complete evidence. */ }
}
function emit(record) {
  const bytes = Buffer.from(JSON.stringify(record) + "\n");
  let offset = 0;
  while (offset < bytes.length) {
    const n = fs.writeSync(ledgerFd, bytes, offset, bytes.length - offset);
    if (n <= 0) throw new Error("short-write");
    offset += n;
  }
  fs.fsyncSync(ledgerFd);
}
function fields(env) {
  return {
    role: env.PRIME_AGENT_INTERNAL_DAEMON_WORKER === "1" ? "worker" :
      env.PRIME_AGENT_INTERNAL_DAEMON_CATALOG === "1" ? "catalog" :
      env.PRIME_AGENT_INTERNAL_OWNED_WORKER === "1" ? "owned-worker" : "node",
    socket: env.PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_SOCKET || null,
    instance: env.PRIME_AGENT_INTERNAL_DAEMON_WORKER_INSTANCE_ID || null,
  };
}
function inherited(env) {
  // Fixture-owned container paths contain no spaces. Reject alternate/ambiguous spellings.
  return env.PAPI41_BIRTH_RUN === run && env.PAPI41_BIRTH_DIR === births &&
    env.PAPI41_STATUS_DIR === statuses && env.PAPI41_PRELOAD === preload &&
    env.NODE_OPTIONS === `--require=${preload}`;
}
try {
  if (process.platform !== "linux" || !run || !births || !statuses || !preload)
    throw new Error("unsupported-preload-config");
  me = { pid: process.pid, start: start(process.pid) };
  key = `${me.pid}-${me.start.slice(5)}`;
  // This preallocated byte is independent of the birth-ledger directory.
  statusFd = fs.openSync(path.join(statuses, key + ".status"), "wx", 0o600);
  latch("1");
  ledgerFd = fs.openSync(path.join(births, key + ".jsonl"), "wx", 0o600);
} catch { fault(); return; }
cp.spawn = function(...args) {
  // Recorder problems MUST NOT replace the application's original returned handle/throw.
  try { if (!failed) latch("1"); } catch { fault(); }
  let child;
  try { child = Reflect.apply(originalSpawn, this, args); }
  catch (error) {
    fault();
    try { emit({ version: 1, run, seq: ++seq, kind: "spawn-failed", parent: me }); } catch { fault(); }
    throw error;
  }
  try {
    const options = (args[1] && !Array.isArray(args[1]) ? args[1] : args[2]) || {};
    const env = options.env || process.env;
    const node = fs.realpathSync(args[0]) === fs.realpathSync(process.execPath);
    if (!Number.isInteger(child.pid) || child.pid <= 0) throw new Error("no-pid");
    // Read before this wrapper returns: pinned libuv has not reaped this original child.
    const identity = { pid: child.pid, start: start(child.pid) };
    const okay = node && inherited(env);
    const birthSeq = ++seq;
    const attribution = fields(env);
    emit({ version: 1, run, seq: birthSeq, kind: "birth", parent: me,
      child: identity, launcher: node ? "node" : "unsupported", inherited: okay, ...attribution });
    child.once("exit", (code, signal) => {
      try {
        fs.writeFileSync(path.join(statuses, `${identity.pid}-${identity.start.slice(5)}.exit.json`),
          JSON.stringify({ version: 1, run, kind: "exit", seq: birthSeq, parent: me,
            child: identity, code, signal, ...attribution }) + "\n", { flag: "wx", mode: 0o600 });
      } catch { fault(); }
    });
    if (!okay) fault();
    if (!failed) latch("0");
  } catch { fault(); }
  return child;
};
try {
  syncBuiltinESMExports();
  fs.writeFileSync(path.join(statuses, key + ".ack.json"), JSON.stringify({
    version: 1, run, identity: me, installed: true, ...fields(process.env),
  }) + "\n", { flag: "wx", mode: 0o600 });
  if (!failed) latch("0");
} catch { fault(); }
