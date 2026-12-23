import { ArrowRight, Building2, LogOut, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import PageState from "../components/PageState";
import ThemeToggle from "../components/ThemeToggle";
import type { MalaysiaState, Mill, MillCreateInput, UUID } from "../types/api";

interface MillSelectorPageProps {
  mills: Mill[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelect: (millId: UUID) => void;
  onLogout: () => void;
  onCreate: (values: MillCreateInput) => Promise<void>;
}

function MillSelectorPage({ mills, loading, error, onRetry, onSelect, onLogout, onCreate }: MillSelectorPageProps) {
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const payload: MillCreateInput = {
      name: String(values.get("name")),
      mpob_licence_number: String(values.get("mpob_licence_number")),
      postal_address: String(values.get("postal_address")),
      email: String(values.get("email")),
      district: String(values.get("district")),
      state: String(values.get("state")) as MalaysiaState,
    };
    setSubmitting(true);
    setCreateError(null);
    try {
      await onCreate(payload);
      form.reset();
      setCreating(false);
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : "Unable to register mill.");
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="selector-page">
    <header className="auth-page__header selector-topbar">
      <a className="brand" href="#" aria-label="TAPAK home"><span className="brand__mark">T</span><span>TAPAK</span></a>
      <div className="selector-actions"><ThemeToggle /><button className="icon-button" type="button" aria-label="Sign out" onClick={onLogout}><LogOut aria-hidden="true" /></button></div>
    </header>
    <section className="selector-content">
      <div className="selector-heading">
        <div><p className="eyebrow">Admin workspace</p><h1>Choose a mill</h1><p className="text-muted">Open a workspace to review suppliers, evidence and batches.</p></div>
        <span className="selector-count">{mills.length} registered {mills.length === 1 ? "mill" : "mills"}</span>
      </div>

      {loading ? <PageState kind="loading" message="Loading registered mills." /> : error ? <PageState kind="error" message={error} onRetry={onRetry} /> : <div className="mill-grid">
        {mills.map((mill) => <button className="mill-card mill-card--select" type="button" key={mill.id} disabled={!mill.is_active} onClick={() => onSelect(mill.id)}>
          <span className="mill-card__top"><span className="mill-card__icon"><Building2 aria-hidden="true" /></span><span className={`status status--${mill.is_active ? "cleared" : "frozen"}`}>{mill.is_active ? "Active" : "Inactive"}</span></span>
          <span className="mill-card__body"><strong>{mill.name}</strong><span>{mill.district}, {mill.state}</span></span>
          <span className="mill-card__footer"><span>MPOB {mill.mpob_licence_number}</span><ArrowRight aria-hidden="true" /></span>
        </button>)}
        <button className="mill-card mill-card--create" type="button" aria-expanded={creating} onClick={() => setCreating((value) => !value)}>
          <span className="mill-card__top"><span className="mill-card__icon"><Plus aria-hidden="true" /></span></span>
          <span className="mill-card__body"><strong>Register a mill</strong><span>Add a new mill to the workspace.</span></span>
          <span className="mill-card__footer"><span>{creating ? "Close registration" : "Create mill profile"}</span><ArrowRight aria-hidden="true" /></span>
        </button>
      </div>}

      {creating && <section className="data-panel admin-create selector-create"><header><h2>New mill</h2><p>Enter the mill’s registered identity and contact details.</p></header><form className="admin-form" onSubmit={submit}>
        <label><span>Name</span><input name="name" required /></label><label><span>MPOB licence</span><input name="mpob_licence_number" required /></label><label><span>Email</span><input name="email" type="email" required /></label><label><span>District</span><input name="district" required /></label><label className="admin-form__wide"><span>Postal address</span><textarea name="postal_address" rows={2} required /></label><label><span>State</span><select name="state"><option value="sabah">Sabah</option><option value="sarawak">Sarawak</option></select></label>
        {createError && <p className="form-error admin-form__wide" role="alert">{createError}</p>}<div className="admin-form__actions admin-form__wide"><button className="button button--secondary" type="button" onClick={() => setCreating(false)}>Cancel</button><button className="button button--primary" disabled={submitting} type="submit">{submitting ? "Registering…" : "Register mill"}</button></div>
      </form></section>}
    </section>
  </main>;
}

export default MillSelectorPage;
