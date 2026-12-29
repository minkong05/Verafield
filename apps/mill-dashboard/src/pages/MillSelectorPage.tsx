import { ArrowLeft, ArrowRight, Building2, LogOut, MapPin, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import DashboardSelect from "../components/DashboardSelect";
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
      {creating && <button className="text-button selector-back" type="button" disabled={submitting} onClick={() => setCreating(false)}>
        <ArrowLeft aria-hidden="true" /> Back to mills
      </button>}
      <div className="selector-heading">
        <h1>{creating ? "Register a mill" : "Choose a mill"}</h1>
        {!creating && !loading && !error && <button className="button button--secondary" type="button" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" /> Register mill
        </button>}
      </div>

      {!creating && (loading ? <PageState kind="loading" message="Loading mills." />
        : error ? <PageState kind="error" message={error} onRetry={onRetry} />
        : mills.length === 0 ? <PageState kind="empty" message="No mills registered." />
        : <ul className="mill-options" aria-label="Mills">
          {mills.map((mill) => <li key={mill.id}>
            <button className="mill-option" type="button" disabled={!mill.is_active} onClick={() => onSelect(mill.id)}>
              <span className="mill-option__icon"><Building2 aria-hidden="true" /></span>
              <span className="mill-option__name">
                <strong>{mill.name}</strong>
                <span><MapPin aria-hidden="true" />{mill.district}, {mill.state === "sabah" ? "Sabah" : "Sarawak"}</span>
              </span>
              <span className="mill-option__licence">MPOB {mill.mpob_licence_number}</span>
              {mill.is_active ? <ArrowRight className="mill-option__arrow" aria-hidden="true" />
                : <span className="status status--frozen">Inactive</span>}
            </button>
          </li>)}
        </ul>)}

      {creating && <section className="selector-create"><form className="admin-form" onSubmit={submit}>
        <label><span>Name</span><input name="name" required /></label><label><span>MPOB licence</span><input name="mpob_licence_number" required /></label><label><span>Email</span><input name="email" type="email" required /></label><label><span>District</span><input name="district" required /></label><label className="admin-form__wide"><span>Postal address</span><textarea name="postal_address" rows={2} required /></label><DashboardSelect label="State" name="state" defaultValue="sabah" required
          options={[{ value: "sabah", label: "Sabah" }, { value: "sarawak", label: "Sarawak" }]} />
        {createError && <p className="form-error admin-form__wide" role="alert">{createError}</p>}<div className="admin-form__actions admin-form__wide"><button className="button button--primary" disabled={submitting} type="submit">{submitting ? "Registering…" : "Register mill"}</button></div>
      </form></section>}
    </section>
  </main>;
}

export default MillSelectorPage;
