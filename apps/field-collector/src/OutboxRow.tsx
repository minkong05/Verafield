import { useState, type FormEvent } from "react";
import { saveItem } from "./store";
import type { OutboxItem, OutboxPayload } from "./types";

interface Props { item: OutboxItem; onChanged: () => Promise<void>; }
export default function OutboxRow({ item, onChanged }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => JSON.stringify(item.payload, null, 2));
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    try {
      const payload = JSON.parse(draft) as unknown;
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw new Error("Record data must be an object.");
      await saveItem({ ...item, payload: payload as OutboxPayload, status: "queued", error: undefined });
      setEditing(false); await onChanged();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save corrections."); }
  }
  return <li><strong>{item.kind}</strong> · {item.status} · {item.id.slice(0, 8)}{item.resultStatus && <> · {item.resultStatus}</>}
    {item.error && <p role="alert">{item.error}</p>}
    {item.status === "conflict" && <p>This record already exists on the server. Ask an admin to reconcile it before continuing.</p>}
    {item.status === "error" && <><button className="secondary" type="button" onClick={() => setEditing((value) => !value)}>{editing ? "Close correction" : "Correct record"}</button>{editing && <form onSubmit={save}><label>Record fields<textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={10} spellCheck={false} /></label><p>Keep the captured times unchanged unless they were entered incorrectly.</p><button type="submit">Save correction for retry</button>{message && <p role="alert">{message}</p>}</form>}</>}
  </li>;
}
