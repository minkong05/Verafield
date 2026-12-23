import { ArrowRight, Building2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { MalaysiaState, Mill, MillAdminUpdate, MillCreateInput, UUID } from "../types/api";

interface AdminMillsPageProps {
  mills: Mill[];
  onCreate: (values: MillCreateInput) => Promise<void>;
  onUpdate: (mill: Mill, values: MillAdminUpdate) => Promise<void>;
  onOpen: (millId: UUID) => void;
}

function AdminMillsPage({ mills, onCreate, onUpdate, onOpen }: AdminMillsPageProps) {
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload: MillCreateInput = { name: String(values.get("name")), mpob_licence_number: String(values.get("mpob_licence_number")), postal_address: String(values.get("postal_address")), email: String(values.get("email")), district: String(values.get("district")), state: String(values.get("state")) as MalaysiaState };
    setSubmitting(true); setError(null);
    try { await onCreate(payload); form.reset(); setCreating(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to register mill."); }
    finally { setSubmitting(false); }
  };

  const toggle = async (mill: Mill) => {
    setError(null);
    try { await onUpdate(mill, { is_active: !mill.is_active }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update mill."); }
  };

  return <>
    <header className="page-heading"><div><p className="eyebrow">Administration</p><h1>Mills</h1><p className="text-muted">Register and manage customer mill accounts.</p></div><button className="button button--primary" type="button" aria-expanded={creating} onClick={() => setCreating((value) => !value)}><Plus aria-hidden="true" />{creating ? "Close registration" : "Register mill"}</button></header>
    {creating && <section className="data-panel admin-create"><header><h2>New mill</h2><p>All identity fields are required by the registry.</p></header><form className="admin-form" onSubmit={submit}>
      <label><span>Name</span><input name="name" required /></label><label><span>MPOB licence</span><input name="mpob_licence_number" required /></label><label><span>Email</span><input name="email" type="email" required /></label><label><span>District</span><input name="district" required /></label><label className="admin-form__wide"><span>Postal address</span><textarea name="postal_address" rows={2} required /></label><label><span>State</span><select name="state" required><option value="sabah">Sabah</option><option value="sarawak">Sarawak</option></select></label>
      {error && <p className="form-error admin-form__wide" role="alert">{error}</p>}<div className="admin-form__actions admin-form__wide"><button className="button button--secondary" type="button" onClick={() => setCreating(false)}>Cancel</button><button className="button button--primary" disabled={submitting} type="submit">{submitting ? "Registering…" : "Register mill"}</button></div>
    </form></section>}
    {!creating && error && <p className="form-error" role="alert">{error}</p>}
    {mills.length === 0 ? <section className="data-panel panel-empty">No mills registered yet. Register one to create its workspace.</section> : <section className="mill-grid" aria-label="Registered mills">
      {mills.map((mill) => <article className="mill-card" key={mill.id}>
        <div className="mill-card__top"><span className="mill-card__icon"><Building2 aria-hidden="true" /></span><span className={`status status--${mill.is_active ? "cleared" : "frozen"}`}>{mill.is_active ? "Active" : "Inactive"}</span></div>
        <div className="mill-card__body"><strong>{mill.name}</strong><span>{mill.district}, {mill.state}</span></div>
        <div className="mill-card__facts"><span>MPOB licence<strong>{mill.mpob_licence_number}</strong></span><span>Contact<strong>{mill.email}</strong></span></div>
        <div className="mill-card__actions"><button className="button button--secondary" type="button" onClick={() => toggle(mill)}>{mill.is_active ? "Deactivate" : "Activate"}</button><button className="button button--primary" type="button" disabled={!mill.is_active} onClick={() => onOpen(mill.id)}>Open workspace <ArrowRight aria-hidden="true" /></button></div>
      </article>)}
    </section>}
  </>;
}

export default AdminMillsPage;
