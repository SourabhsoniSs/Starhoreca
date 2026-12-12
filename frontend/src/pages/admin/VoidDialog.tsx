import { useState } from "react";
import { Button, Field, Modal, Textarea } from "../../ui/kit";

/** Asks why a payment recorded by mistake is being voided, then runs `onVoid`. */
export function VoidDialog({
  title,
  summary,
  loading,
  onClose,
  onVoid,
}: {
  title: string;
  summary: string;
  loading: boolean;
  onClose: () => void;
  onVoid: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={loading} disabled={reason.trim().length < 3} onClick={() => onVoid(reason.trim())}>
            Void payment
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-m3-on-surface-variant">{summary}</p>
      <Field label="Reason *">
        <Textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Entered twice by mistake" />
      </Field>
    </Modal>
  );
}
