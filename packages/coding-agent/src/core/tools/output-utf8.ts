import { TextDecoder } from "node:util";

export type OutputPipe = "stdout" | "stderr";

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
