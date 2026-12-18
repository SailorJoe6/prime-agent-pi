import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { Editor } from "../../src/components/editor.js";
import { ProcessTerminal } from "../../src/terminal.js";
import {
	type DefaultTerminalColors,
	getDefaultTerminalColors,
	onDefaultTerminalColorsChange,
	parseOscColorResponse,
} from "../../src/terminal-colors.js";
import { TUI } from "../../src/tui.js";
import { defaultEditorTheme } from "../test-themes.js";
import { VirtualTerminal } from "../virtual-terminal.js";

const pipeName = process.argv[2];
const profile = process.argv[3] ?? "modern-vt";
assert.ok(profile === "modern-vt" || profile === "supported-raw");
assert.equal(process.version, profile === "supported-raw" ? "v22.12.0" : "v22.24.0");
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
const startupChunks: string[] = [];
const startupColors: Partial<DefaultTerminalColors> = {};
let startupInput = "";
let startupComplete = false;
let rejectStartup: ((error: Error) => void) | undefined;
let unsubscribeStartup = () => {};
let received = "";
let pending: { input: string; resolve: () => void; reject: (error: Error) => void } | undefined;
let failure: Error | undefined;

function send(kind: string, value: unknown): void {
	socket.write(`${kind} ${Buffer.from(JSON.stringify(value)).toString("base64")}\n`);
}

function abort(error: Error): void {
	failure = error;
	rejectStartup?.(error);
	pending?.reject(error);
}

socket.on("error", abort);
socket.on("end", () => abort(new Error("Controller disconnected")));
const capture = (data: string) => {
	if (!startupComplete) {
		startupChunks.push(data);
		startupInput += data;
		if (startupInput.length > 4096) {
			abort(new Error("Startup input exceeded 4096 characters"));
			return;
		}
		const replies = startupInput.match(/\x1b\](?:10|11);[^\x07\x1b]+(?:\x07|\x1b\\)/g) ?? [];
		for (const sequence of replies) {
			const response = parseOscColorResponse(sequence);
			if (response) startupColors[response.kind] = response.rgb;
		}
		send("OBSERVED", { name: "startup-input", chunk: data, colors: { ...startupColors } });
		return;
	}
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
	const startupReady = new Promise<void>((resolve, reject) => {
		rejectStartup = reject;
		unsubscribeStartup = onDefaultTerminalColorsChange(() => {
			try {
				assert.ok(
					startupColors.foreground && startupColors.background,
					"Probe callback requires both observed OSC replies",
				);
				assert.deepEqual(getDefaultTerminalColors(), startupColors);
				startupComplete = true;
				send("OBSERVED", {
					name: "startup-probe-complete",
					colors: getDefaultTerminalColors(),
					startupChunks: [...startupChunks],
				});
				resolve();
			} catch (error) {
				abort(error instanceof Error ? error : new Error(String(error)));
			}
		});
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
	await startupReady;
	rejectStartup = undefined;
	unsubscribeStartup();
	assert.deepEqual(delivered, []);
	assert.deepEqual(submitted, []);
	assert.equal(editor.getText(), "");
	let helper: { available: boolean; resolved?: string; version?: string; error?: string; code?: string };
	try {
		const require = createRequire(import.meta.url);
		require("koffi");
		const metadata: unknown = require("koffi/package.json");
		assert.ok(typeof metadata === "object" && metadata !== null && "version" in metadata);
		assert.equal(typeof metadata.version, "string");
		helper = { available: true, resolved: require.resolve("koffi"), version: String(metadata.version) };
	} catch (error) {
		helper = {
			available: false,
			error: error instanceof Error ? error.message : String(error),
			code: error instanceof Error && "code" in error ? String(error.code) : undefined,
		};
	}
	assert.equal(helper.available, profile !== "supported-raw");
	if (profile === "supported-raw") assert.equal(helper.code, "MODULE_NOT_FOUND");
	send("READY", {
		profile,
		platform: process.platform,
		node: process.version,
		uv: process.versions.uv,
		stdinTTY: process.stdin.isTTY,
		stdoutTTY: process.stdout.isTTY,
		raw: process.stdin.isRaw,
		helper,
		startupChunks: [...startupChunks],
		startupColors,
		classification: "source-backed console-input equivalent; not clipboard capture",
		bracketedMode: "requested by unmodified ProcessTerminal; host private mode not introspected",
		rawHostEvidence: false,
	});

	const text = "first\r\rsecond";
	const expected = "first\n\nsecond";
	if (profile === "supported-raw") {
		await inject(text);
		snapshot("raw-whole-queue");
		assert.deepEqual(delivered, [`\x1b[200~${text}\x1b[201~`]);
		assert.deepEqual(submitted, []);
		assert.equal(editor.getText(), expected);
		await inject("\r");
		snapshot("raw-independent-enter");
		assert.deepEqual(submitted, [expected]);
		assert.equal(editor.getText(), "");
	} else {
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
		profile,
		error: error instanceof Error ? error.stack : String(error),
		startupChunks,
		startupComplete,
		chunks,
		delivered,
		submitted,
		text: editor.getText(),
	});
	process.exitCode = 1;
} finally {
	unsubscribeStartup();
	terminal.stop();
	process.stdin.removeListener("data", capture);
	await new Promise<void>((resolve) => socket.end(resolve));
	socket.destroy();
}
