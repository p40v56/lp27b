export function mayReadAdminData(role: string | null, assurance: string | undefined) {
  return role === "admin" && assurance === "aal2";
}

export function adminCodeSender(config: Record<string, unknown>, email: string): string | null {
  if (config['access_email_enabled'] !== true) return null;
  if (config['access_email_mode'] === "owner_test") {
    const recipient = config['access_email_test_recipient'];
    return typeof recipient === "string" && recipient.toLowerCase() === email.toLowerCase()
      ? "onboarding@resend.dev" : null;
  }
  const sender = config['sender_email'];
  return config['sender_verified'] === true && typeof sender === "string" ? sender : null;
}

export function jsonText(value: unknown, language = "fr"): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const result = Reflect.get(value, language);
  return typeof result === "string" ? result : "";
}