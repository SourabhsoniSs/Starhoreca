import { API_BASE } from "../store/api";
import type { HealthResponse } from "../types/api";

export const fetchHealth = async (): Promise<HealthResponse> => {
  const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(10000) });
  const data = (await res.json().catch(() => null)) as (HealthResponse & { message?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.message || `API responded with ${res.status}`);
  return data;
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof DOMException && error.name === "TimeoutError") return "The API server did not respond in time.";
  if (error instanceof TypeError) return "Unable to reach the API server.";
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
};
