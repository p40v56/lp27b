import { describe, expect, it } from "vitest";
import { adminCodeSender, mayReadAdminData } from "@/lib/admin-policy";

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

describe("Administrator code sender", () => {
  const testConfig = { access_email_enabled: true, access_email_mode: "owner_test", access_email_test_recipient: "philippe.vizioz@gmail.com", sender_email: "mariage@lp27.fr", sender_verified: false };
  it("restricts the temporary test sender to Philippe", () => {
    expect(adminCodeSender(testConfig, "philippe.vizioz@gmail.com")).toBe("onboarding@resend.dev");
    expect(adminCodeSender(testConfig, "other@example.com")).toBeNull();
  });
  it("keeps access email disabled unless explicitly enabled", () => {
    expect(adminCodeSender({ ...testConfig, access_email_enabled: false }, "philippe.vizioz@gmail.com")).toBeNull();
  });
  it("requires verification before using the official sender", () => {
    expect(adminCodeSender({ ...testConfig, access_email_mode: "live" }, "philippe.vizioz@gmail.com")).toBeNull();
    expect(adminCodeSender({ ...testConfig, access_email_mode: "live", sender_verified: true }, "philippe.vizioz@gmail.com")).toBe("mariage@lp27.fr");
  });
});