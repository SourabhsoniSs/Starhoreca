import { useAppSelector } from "../store";
import { API_BASE } from "../store/api";

/** Hook for uploading an image as an authenticated admin user. Returns the public image URL. */
export function useAdminUpload() {
  const token = useAppSelector((s) => s.auth.admin?.token);
  return async (file: File): Promise<string> => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE}/uploads`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = (await res.json()) as { url?: string; message?: string };
    if (!res.ok || !json.url) throw new Error(json.message ?? "Upload failed");
    return json.url;
  };
}
