import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { Editor } from "../../src/components/editor.js";
import { ProcessTerminal } from "../../src/terminal.js";
import { TUI } from "../../src/tui.js";
import { defaultEditorTheme } from "../test-themes.js";
import { VirtualTerminal } from "../virtual-terminal.js";

const pipeName = process.argv[2];
assert.match(pipeName, /^papi206-[a-f0-9-]+$/);
assert.equal(process.platform, "win32");
assert.equal(process.stdin.isTTY, true);
assert.equal(process.stdout.isTTY, true);
const socket = createConnection(`\\\\.\\pipe\\${pipeName}`);
const terminal = new ProcessTerminal();
const editor = new Editor(new TUI(new VirtualTerminal()), defaultEditorTheme);
const delivered: string[] = [];
const submitted: string[] = [];
editor.onSubmit = (value) => submitted.push(value);
const chunks: string[] = [];
let received = "";
let pending: { input: string; resolve: () => void; reject: (error: Error) => void } | undefined;
let failure: Error | undefined;

function send(kind: string, value: unknown): void {
	socket.write(`${kind} ${Buffer.from(JSON.stringify(value)).toString("base64")}\n`);
}

function abort(error: Error): void {
	failure = error;
	pending?.reject(error);
}

socket.on("error", abort);
socket.on("end", () => abort(new Error("Controller disconnected")));
const capture = (data: string) => {
	chunks.push(data);
	if (!pending) return;
	received += data;
	const phase = pending;
	queueMicrotask(() => {
		try {
			if (pending !== phase) return;
			assert.ok(pending.input.startsWith(received), "Unexpected or interleaved console input; preserve capture");
			if (received === pending.input) {
				const resolve = pending.resolve;
				pending = undefined;
				resolve();
			}
		} catch (error) {
			abort(error instanceof Error ? error : new Error(String(error)));
		}
	});
};

async function inject(input: string): Promise<void> {
	if (failure) throw failure;
	received = "";
	await new Promise<void>((resolve, reject) => {
		pending = { input, resolve, reject };
		socket.write(`INJECT ${Buffer.from(input).toString("base64")}\n`);
	});
}

function snapshot(name: string): void {
	send("OBSERVED", {
		name,
		chunks: [...chunks],
		delivered: [...delivered],
		submitted: [...submitted],
		text: editor.getText(),
	});
}

try {
	await new Promise<void>((resolve, reject) => {
		socket.once("connect", resolve);
		socket.once("error", reject);
	});
	process.stdin.on("data", capture);
	terminal.start(
		(data) => {
			delivered.push(data);
			editor.handleInput(data);
		},
		() => {},
	);
	assert.equal(process.stdin.isRaw, true);
	let helper: { available: boolean; resolved?: string; version?: string; error?: string };
	try {
		const require = createRequire(import.meta.url);
		require("koffi");
		const metadata: unknown = require("koffi/package.json");
		assert.ok(typeof metadata === "object" && metadata !== null && "version" in metadata);
		assert.equal(typeof metadata.version, "string");
		helper = { available: true, resolved: require.resolve("koffi"), version: String(metadata.version) };
	} catch (error) {
		helper = { available: false, error: error instanceof Error ? error.message : String(error) };
	}
	send("READY", {
		platform: process.platform,
		node: process.version,
		uv: process.versions.uv,
		stdinTTY: process.stdin.isTTY,
		stdoutTTY: process.stdout.isTTY,
		raw: process.stdin.isRaw,
		helper,
		classification: "source-backed console-input equivalent; not clipboard capture",
		bracketedMode: "requested by unmodified ProcessTerminal; host private mode not introspected",
		rawHostEvidence: false,
	});

	const text = "first\r\rsecond";
	const expected = "first\n\nsecond";
	for (const { name, parts } of [
		{ name: "whole-queue", parts: [`\x1b[200~${text}\x1b[201~`] },
		// The end marker splits inside paste mode; no parser timeout is used as an acknowledgement.
		{ name: "split-end-marker", parts: [`\x1b[200~${text}\x1b[20`, "1~"] },
	]) {
		delivered.length = 0;
		submitted.length = 0;
		for (let index = 0; index < parts.length; index++) {
			await inject(parts[index]);
			snapshot(`${name}-part-${index}`);
			assert.deepEqual(submitted, []);
			if (index < parts.length - 1) {
				assert.deepEqual(delivered, []);
				assert.equal(editor.getText(), "");
			}
		}
		assert.deepEqual(delivered, [`\x1b[200~${text}\x1b[201~`]);
		assert.equal(editor.getText(), expected);
		await inject("\r");
		snapshot(`${name}-independent-enter`);
		assert.deepEqual(submitted, [expected]);
		assert.equal(editor.getText(), "");
	}

	await inject("ty");
	await inject("ped");
	snapshot("ordinary-typing");
	assert.equal(editor.getText(), "typed");
	assert.deepEqual(submitted, [expected]);
	await inject("\r");
	snapshot("typing-enter");
	assert.deepEqual(submitted, [expected, "typed"]);
	assert.equal(editor.getText(), "");
	send("DONE", { passed: true, rawHostEvidence: false, allAcceptanceCriteriaComplete: false });
} catch (error) {
	send("FAIL", {
		error: error instanceof Error ? error.stack : String(error),
		chunks,
		delivered,
		submitted,
		text: editor.getText(),
	});
	process.exitCode = 1;
} finally {
	terminal.stop();
	process.stdin.removeListener("data", capture);
	await new Promise<void>((resolve) => socket.end(resolve));
	socket.destroy();
}
