import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("maps contract error codes per contract", () => {
    const e = new Error("HostError: Error(Contract, #11)\nEvent log ...");
    expect(friendlyError(e, "vault")).toMatch(/more than is left/);
    expect(friendlyError(new Error("Error(Contract, #1)"), "registry")).toMatch(/already registered/);
    expect(friendlyError(new Error("Error(Contract, #1)"), "faucet")).toMatch(/already claimed/);
  });
  it("recognises wallet rejections", () => {
    expect(friendlyError(new Error("User declined access"))).toMatch(/cancelled/);
  });
  it("keeps unknown messages readable", () => {
    expect(friendlyError(new Error("x".repeat(400)))).toHaveLength(221);
  });
});
