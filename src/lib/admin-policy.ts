export function mayReadAdminData(role: string | null, assurance: string | undefined) {
  return role === "admin" && assurance === "aal2";
}

export function jsonText(value: unknown, language = "fr"): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const result = Reflect.get(value, language);
  return typeof result === "string" ? result : "";
}