export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function safeHttpUrl(raw: string | null | undefined, fallback = ""): string {
  return isSafeHttpUrl(raw) ? (raw as string) : fallback;
}
