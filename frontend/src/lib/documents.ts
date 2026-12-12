import { store } from "../store";
import { API_BASE, roleForUrl } from "../store/api";

/**
 * Fetches a server-rendered printable document (invoice, packing slip, picking list)
 * with the right panel's token and opens it in a new tab ready to print.
 */
export async function openDocument(path: string, body?: unknown, opened?: Window | null): Promise<void> {
  // open synchronously so popup blockers allow it, then fill it in. A caller that must wait
  // for something first (e.g. the invoice being created) opens the tab itself during the click
  // and passes it in.
  const win = opened !== undefined ? opened : window.open("", "_blank");
  const token = store.getState().auth[roleForUrl(path)]?.token;
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) {
      let message = "Could not open document";
      try {
        message = (JSON.parse(text) as { message?: string }).message ?? message;
      } catch {
        /* not json */
      }
      throw new Error(message);
    }
    if (!win) throw new Error("Allow pop-ups for this site to open documents");
    // The document carries a policy that forbids scripts (it is shown in a window of this site,
    // so a script in it could read the sign-in tokens). Its Print button is wired from here.
    win.document.open();
    win.document.write(text);
    win.document.close();
    win.document.querySelectorAll("[data-print]").forEach((b) => b.addEventListener("click", () => win.print()));
  } catch (e) {
    win?.close();
    throw e;
  }
}
