import { useState, type ReactNode } from "react";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { downloadCsv } from "../lib/format";
import { parseCsv } from "../lib/csv";
import { errorMessage } from "../store/api";
import type { ImportResult } from "../store/opsApi";
import { Badge, Button, Modal, Table, Td } from "./kit";

type Run = (body: { rows: Record<string, string>[]; dryRun: boolean }) => { unwrap: () => Promise<ImportResult> };

/**
 * Two-step CSV import: pick a file -> server validates every row (dry run) -> review -> apply.
 * Nothing is written until the preview has no errors and the user confirms.
 */
export function ImportCsvModal({
  title,
  help,
  template,
  templateName,
  run,
  onClose,
}: {
  title: string;
  help: ReactNode;
  template: Record<string, unknown>[];
  templateName: string;
  run: Run;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file: File) => {
    setPreview(null);
    setFileName(file.name);
    try {
      const parsed = parseCsv(await file.text());
      if (!parsed.length) throw new Error("No data rows found in this file");
      if (parsed.length > 3000) throw new Error("Up to 3,000 rows per import. Split the file and import in parts.");
      setRows(parsed);
      setBusy(true);
      setPreview(await run({ rows: parsed, dryRun: true }).unwrap());
    } catch (e) {
      setRows(null);
      toast.error(errorMessage(e, (e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!rows) return;
    setBusy(true);
    try {
      const res = await run({ rows, dryRun: false }).unwrap();
      toast.success(`Imported: ${res.summary.create} added, ${res.summary.update} updated`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const s = preview?.summary;
  const changes = s ? s.create + s.update : 0;
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy && Boolean(preview)} disabled={!preview || s!.error > 0 || changes === 0} onClick={apply}>
            {s?.error ? "Fix errors to import" : `Import ${changes} row${changes === 1 ? "" : "s"}`}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-2xl bg-m3-surface-low p-4 text-m3-on-surface-variant">{help}</div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="m3-state-layer inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-m3-primary px-5 font-semibold text-m3-on-primary shadow-xs">
            <FileUp className="h-4 w-4" /> Choose CSV file
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          </label>
          <Button variant="ghost" onClick={() => downloadCsv(templateName, template)}>Download template</Button>
          {fileName && <span className="text-xs text-m3-on-surface-variant">{fileName}{rows ? ` · ${rows.length} rows` : ""}</span>}
        </div>

        {busy && !preview && <p className="text-m3-on-surface-variant">Checking rows…</p>}
        {s && (
          <>
            <div className="flex flex-wrap gap-2">
              <Badge tone="green">{s.create} new</Badge>
              <Badge tone="blue">{s.update} updates</Badge>
              {s.skip > 0 && <Badge>{s.skip} unchanged</Badge>}
              {s.error > 0 && <Badge tone="red">{s.error} errors</Badge>}
            </div>
            <div className="max-h-80 overflow-y-auto rounded-2xl border border-m3-outline-variant/65">
              <Table head={["Row", "Key", "Result", "Details"]}>
                {[...preview!.results]
                  .sort((a, b) => Number(b.action === "error") - Number(a.action === "error"))
                  .slice(0, 300)
                  .map((r) => (
                    <tr key={r.row} className="hover:bg-m3-surface-low">
                      <Td>{r.row}</Td>
                      <Td className="font-mono text-xs">{r.key}</Td>
                      <Td>
                        <Badge tone={r.action === "error" ? "red" : r.action === "create" ? "green" : r.action === "update" ? "blue" : "gray"}>{r.action}</Badge>
                      </Td>
                      <Td className="text-xs text-m3-error">{r.message}</Td>
                    </tr>
                  ))}
              </Table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
