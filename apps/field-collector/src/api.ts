import { forgetOfficer } from "./offlineAccess";
import type { HouseholdEvidence, OutboxPayload, OutboxKind, HouseholdSummary, LandDocumentRule, LandType, MalaysiaState, Mill, PlotRecord, UUID, User } from "./types";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";
const KEY = "tapak.field.session";
export interface Session { token: string; expiresAt: string; email: string; }
export class ApiError extends Error { constructor(public status: number, message: string, public fields: string[] = []) { super(message); } }
export function getSession(): Session | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try { const session = JSON.parse(raw) as Session; if (Date.parse(session.expiresAt) > Date.now()) return session; } catch { /* invalid storage */ }
  localStorage.removeItem(KEY); return null;
}
export function clearSession() { localStorage.removeItem(KEY); }
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const session = getSession();
  const response = await fetch(`${BASE}${path}`, { ...init, headers: { Accept: "application/json", ...(session ? { Authorization: `Bearer ${session.token}` } : {}), ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { detail?: string | Array<{ msg: string; loc?: Array<string | number> }> };
    if (response.status === 401 && path !== "/auth/login" && session && getSession()?.token === session.token) {
      clearSession();
      forgetOfficer();
    }
    const fields = Array.isArray(body.detail)
      ? body.detail.flatMap((item) => item.loc?.slice(1).map(String).filter((part) => !/^\d+$/.test(part)) ?? [])
      : [];
    throw new ApiError(response.status, typeof body.detail === "string" ? body.detail
      : body.detail?.map((item) => item.msg).join("; ") || `Request failed (${response.status})`, fields);
  }
  return response.json() as Promise<T>;
}
export async function login(email: string, password: string): Promise<Session> {
  const token = await request<{ access_token: string; expires_at: string }>("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const session = { token: token.access_token, expiresAt: token.expires_at, email: email.trim().toLowerCase() };
  localStorage.setItem(KEY, JSON.stringify(session)); return session;
}
export const me = () => request<User>("/auth/me");
export const mills = () => request<Mill[]>("/mills");
export const rule = (state: MalaysiaState, landType: LandType) => request<LandDocumentRule>(`/land-ownership-rules/${state}/${landType}`);
export const households = (millId: UUID) => request<HouseholdSummary[]>(`/mills/${millId}/dashboard`);
export const fieldEvidence = (millId: UUID, householdId?: UUID) =>
  request<HouseholdEvidence[]>(`/mills/${millId}/field-evidence${householdId ? `?household_id=${householdId}` : ""}`);
export const fieldEvidenceDetail = (millId: UUID, householdId: UUID, kind: OutboxKind, plotId?: UUID) =>
  request<{ id: UUID; payload: OutboxPayload }>(
    `/mills/${millId}/field-evidence/${householdId}/${kind}${plotId ? `?plot_id=${plotId}` : ""}`,
  );
export const plots = (millId: UUID, householdId: UUID) => request<PlotRecord[]>(`/mills/${millId}/households/${householdId}/plots`);
