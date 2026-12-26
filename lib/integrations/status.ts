export type Health = { health: "confirmed" | "failed" | "not_tested"; error: string | null };
export const NOT_TESTED: Health = { health: "not_tested", error: null };

/** Read-only metadata request, never synthesis or model inference. */
export async function probeGemini(key: string | undefined, fetcher: typeof fetch = fetch): Promise<Health> {
  if (!key?.trim()) return NOT_TESTED;
  try {
    const response = await fetcher("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(6000), cache: "no-store",
    });
    if (response.ok) return { health: "confirmed", error: null };
    return { health: "failed", error: response.status === 401 || response.status === 403
      ? "Ключ отклонён или нет доступа."
      : `Сервис вернул HTTP ${response.status}.` };
  } catch {
    return { health: "failed", error: "Нет ответа от сервиса." };
  }
}

/** All integrations are computed only after verified owner auth, no GET side effects for guests. */
export async function ownerStatus<T>(isOwner: boolean, read: () => Promise<T>) {
  if (!isOwner) return { status: 401 as const, body: { error: "Unauthorized" } };
  return { status: 200 as const, body: await read() };
}
