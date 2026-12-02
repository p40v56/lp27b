import { describe, expect, it } from "vitest";
import { mayReadAdminData } from "@/lib/admin-policy";

describe("Private administrator access", () => {
  it("requires the second sign-in step even for an administrator", () => {
    expect(mayReadAdminData("admin", "aal1")).toBe(false);
    expect(mayReadAdminData("admin", "aal2")).toBe(true);
  });
  it("does not grant administration to a guest with a second-step session", () => {
    expect(mayReadAdminData("guest", "aal2")).toBe(false);
    expect(mayReadAdminData(null, "aal2")).toBe(false);
  });
});