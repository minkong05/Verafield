import type { User } from "./types";

const key = "tapak.field.officer";
const accessHours = 48;
export type Officer = Pick<User, "id" | "email">;

export interface VisitAccess {
  officerId: string;
  until: string;
}

export function rememberOfficer(officer: Officer) {
  localStorage.setItem(key, JSON.stringify({ id: officer.id, email: officer.email }));
}

export function rememberedOfficer(): Officer | null {
  try {
    const officer = JSON.parse(localStorage.getItem(key) ?? "null");
    return typeof officer?.id === "string" && typeof officer.email === "string" ? officer : null;
  } catch {
    return null;
  }
}

export function forgetOfficer() {
  localStorage.removeItem(key);
}

export function newVisitAccess(officer: Officer): VisitAccess {
  return { officerId: officer.id, until: new Date(Date.now() + accessHours * 3600000).toISOString() };
}

export function canOpenVisit(officer: Officer | null, access?: VisitAccess) {
  return Boolean(officer && access?.officerId === officer.id && Date.parse(access.until) > Date.now());
}
