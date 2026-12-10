// Ask for a secret in the terminal without echoing it, for CLI scripts such as db:seed-admin.
// Reads raw keystrokes, so the value never appears on screen, in a file or in shell history.

interface PromptInput {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
  setEncoding(encoding: BufferEncoding): unknown;
  resume(): unknown;
  pause(): unknown;
  on(event: "data", listener: (chunk: string) => void): unknown;
  off(event: "data", listener: (chunk: string) => void): unknown;
}

interface PromptOutput {
  write(text: string): unknown;
}

export class PromptCancelled extends Error {
  constructor() {
    super("Cancelled");
  }
}

/**
 * Prints `question`, then reads one line with echo off. Enter finishes, Backspace deletes,
 * Ctrl+C cancels (rejects with PromptCancelled). Rejects when stdin is not a terminal.
 */
export function askHidden(
  question: string,
  input: PromptInput = process.stdin,
  output: PromptOutput = process.stdout,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!input.isTTY || !input.setRawMode) {
      reject(new Error("No terminal to ask for the password in"));
      return;
    }

    let value = "";
    const finish = (done: () => void) => {
      input.off("data", onData);
      input.setRawMode?.(false);
      input.pause();
      output.write("\n");
      done();
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") return finish(() => resolve(value));
        if (ch === "\u0003" || ch === "\u0004") return finish(() => reject(new PromptCancelled()));
        if (ch === "\u007f" || ch === "\b") {
          value = Array.from(value).slice(0, -1).join("");
          continue;
        }
        if (ch >= " ") value += ch;
      }
    };

    output.write(question);
    input.setRawMode(true);
    input.setEncoding("utf8");
    input.on("data", onData);
    input.resume();
  });
}
