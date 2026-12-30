import { Building2, Clock3, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import DashboardSelect from "../components/DashboardSelect";
import PageState from "../components/PageState";
import type { Mill, User, UserCreateInput, UserRole, UUID } from "../types/api";

interface AdminUsersPageProps {
  currentUserId: UUID;
  users: User[];
  mills: Mill[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreate: (values: UserCreateInput) => Promise<void>;
  onToggle: (user: User) => Promise<void>;
}

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "always" });
const fullDate = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short" });

function lastSignIn(date: Date, now: number) {
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000));
  if (minutes === 0) return "Just now";
  if (minutes < 60) return relativeTime.format(-minutes, "minute");
  if (minutes < 1440) return relativeTime.format(-Math.floor(minutes / 60), "hour");
  if (minutes < 43_200) return relativeTime.format(-Math.floor(minutes / 1440), "day");
  return fullDate.format(date);
}

function AdminUsersPage({ currentUserId, users, mills, loading, error: loadError, onRetry, onCreate, onToggle }: AdminUsersPageProps) {
  const [creating, setCreating] = useState(false);
  const [role, setRole] = useState<UserRole>("mill_user");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setSubmitting(true); setActionError(null);
    try {
      await onCreate({ email: String(values.get("email")), password: String(values.get("password")), role, mill_id: role === "mill_user" ? String(values.get("mill_id")) : null });
      form.reset(); setRole("mill_user"); setCreating(false);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : "Unable to create user."); }
    finally { setSubmitting(false); }
  };

  const toggle = async (user: User) => {
    setActionError(null);
    try { await onToggle(user); }
    catch (reason) { setActionError(reason instanceof Error ? reason.message : "Unable to update user."); }
  };

  const now = Date.now();
  const millName = (millId: UUID | null) => millId ? mills.find((mill) => mill.id === millId)?.name ?? millId.slice(0, 8) : "TAPAK";

  return <>
    <header className="page-heading"><div><h1>Users</h1></div><button className="button button--primary" type="button" onClick={() => setCreating((value) => !value)}><Plus aria-hidden="true" />Create user</button></header>
    {creating && <section className="data-panel admin-create"><header><h2>New user</h2><p>Role and mill assignment are fixed after creation.</p></header><form className="admin-form" onSubmit={submit}>
      <label><span>Email</span><input name="email" type="email" required /></label><label><span>Password</span><input name="password" type="password" minLength={12} required /></label>
      <DashboardSelect label="Role" name="role" value={role} onSelect={(value) => setRole(value as UserRole)}
        options={[{ value: "mill_user", label: "Mill user" }, { value: "admin", label: "Admin" }]} />
      {role === "mill_user" && <DashboardSelect label="Mill" name="mill_id" required placeholder="Select a mill"
        options={mills.filter((mill) => mill.is_active).map((mill) => ({ value: mill.id, label: mill.name }))} />}
      {actionError && <p className="form-error admin-form__wide" role="alert">{actionError}</p>}<div className="admin-form__actions admin-form__wide"><button className="button button--secondary" type="button" onClick={() => setCreating(false)}>Cancel</button><button className="button button--primary" type="submit" disabled={submitting}>{submitting ? "Creating…" : "Create user"}</button></div>
    </form></section>}
    {!creating && actionError && <p className="form-error" role="alert">{actionError}</p>}
    {loading ? <PageState kind="loading" message="Loading user accounts." /> : loadError ? <PageState kind="error" message={loadError} onRetry={onRetry} /> : users.length === 0 ? <PageState kind="empty" message="No user accounts found." /> :
      <ul className="user-directory" aria-label="User accounts">
        {users.map((user) => {
          const current = user.id === currentUserId;
          const timestamp = user.last_signed_in_at;
          const signedIn = timestamp ? new Date(timestamp) : null;
          const signInLabel = signedIn && Number.isFinite(signedIn.getTime()) ? lastSignIn(signedIn, now) : null;
          const action = user.is_active ? "Deactivate" : "Activate";
          return (
            <li className="user-card" key={user.id}>
              <header className="user-card__identity">
                <span className="user-card__avatar" aria-hidden="true">{user.email.slice(0, 2).toUpperCase()}</span>
                <div>
                  <h2>{user.email}</h2>
                  <p>{user.role === "mill_user" ? "Mill user" : "Admin"}{current && " · You"}</p>
                </div>
              </header>
              <p className="user-card__workspace"><Building2 aria-hidden="true" />{millName(user.mill_id)}</p>
              <div className="user-card__footer">
                <div className="user-card__sign-in">
                  <Clock3 aria-hidden="true" />
                  <dl>
                    <dt>Last sign-in</dt>
                    <dd>{signInLabel && signedIn
                      ? <time dateTime={timestamp ?? undefined} title={fullDate.format(signedIn)}>{signInLabel}</time>
                      : "No sign-in recorded"}</dd>
                  </dl>
                </div>
                <div className="user-card__access">
                  <span className={`status status--${user.is_active ? "cleared" : "frozen"}`}>{user.is_active ? "Enabled" : "Disabled"}</span>
                  {!current && <button className="button button--secondary" type="button"
                    aria-label={`${action} ${user.email}`} onClick={() => toggle(user)}>{action}</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>}
  </>;
}

export default AdminUsersPage;
