import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { askHidden, PromptCancelled } from "./hidden-prompt";

function fakeTerminal(isTTY = true) {
  const input = Object.assign(new EventEmitter(), {
    isTTY,
    raw: false,
    setRawMode(mode: boolean) {
      input.raw = mode;
    },
    setEncoding() {},
    resume() {},
    pause() {},
  });
  const written: string[] = [];
  const output = { write: (text: string) => written.push(text) };
  return { input, output, written };
}

describe("askHidden", () => {
  it("returns the typed value without echoing it", async () => {
    const { input, output, written } = fakeTerminal();
    const answer = askHidden("Password: ", input, output);
    expect(input.raw).toBe(true);
    input.emit("data", "corr");
    input.emit("data", "ect horse\r");
    await expect(answer).resolves.toBe("correct horse");
    expect(written.join("")).toBe("Password: \n");
    expect(input.raw).toBe(false);
  });

  it("handles backspace and ignores control characters", async () => {
    const { input, output } = fakeTerminal();
    const answer = askHidden("? ", input, output);
    input.emit("data", "abx\u007fc\u001b\r");
    await expect(answer).resolves.toBe("abc");
  });

  it("rejects on Ctrl+C", async () => {
    const { input, output } = fakeTerminal();
    const answer = askHidden("? ", input, output);
    input.emit("data", "abc\u0003");
    await expect(answer).rejects.toBeInstanceOf(PromptCancelled);
    expect(input.raw).toBe(false);
  });

  it("refuses when there is no terminal", async () => {
    const { input, output } = fakeTerminal(false);
    await expect(askHidden("? ", input, output)).rejects.toThrow("No terminal");
  });
});
