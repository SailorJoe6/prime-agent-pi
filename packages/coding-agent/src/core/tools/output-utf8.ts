import { TextDecoder } from "node:util";

export type OutputPipe = "stdout" | "stderr";

type OutputCallback = (data: Buffer) => void;
type PipeOutputCallback = (data: Buffer, pipe: OutputPipe) => void;

// Only the local backend uses this association. Extensions still see a
// one-argument callback, and wrappers that replace it keep the raw byte path.
const pipeCallbacks = new WeakMap<OutputCallback, PipeOutputCallback>();

export function withOutputPipes(callback: (data: Buffer, pipe?: OutputPipe) => void): OutputCallback {
	const onData = (data: Buffer) => callback(data);
	pipeCallbacks.set(onData, callback);
	return onData;
}

export function outputCallbackForPipe(onData: OutputCallback, pipe: OutputPipe): OutputCallback {
	const callback = pipeCallbacks.get(onData);
	return callback ? (data) => callback(data, pipe) : onData;
}

/** Legacy producers supply one merged stream; local producers identify each pipe. */
export class OutputUtf8Decoder {
	private readonly decoders = new Map<OutputPipe | undefined, TextDecoder>();

	decode(data: Buffer, pipe?: OutputPipe): string {
		let decoder = this.decoders.get(pipe);
		if (!decoder) {
			decoder = new TextDecoder();
			this.decoders.set(pipe, decoder);
		}
		return decoder.decode(data, { stream: true });
	}

	*finish(): Iterable<string> {
		for (const decoder of this.decoders.values()) yield decoder.decode();
		this.decoders.clear();
	}
}
