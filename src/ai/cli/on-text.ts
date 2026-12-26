// What a command-line AI writes, as text: the stream is read as UTF-8, so a character cut between two pieces of
// output (a Chinese character is 3 bytes) is put together again instead of turning into "�" (code review 12-22).

/** The few things of a child process's output stream this needs. */
export interface TextStream { setEncoding(encoding: "utf8"): unknown; on(event: "data", listener: (d: string | Uint8Array) => void): unknown }

/** Call `f` with each piece of text the stream writes (none = nothing). */
export function onText(stream: TextStream | null | undefined, f: (text: string) => void): void {
  if (!stream) return;
  stream.setEncoding("utf8");
  stream.on("data", d => f(typeof d === "string" ? d : new TextDecoder().decode(d)));
}
