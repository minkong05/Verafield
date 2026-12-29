import { useEffect, useRef, useState, type ReactNode } from "react";
import { getDraft, putDraft, type FormDraft } from "./store";

export function DraftLoader({ draftKey, children }: {
  draftKey: string;
  children: (draft?: FormDraft) => ReactNode;
}) {
  const [loaded, setLoaded] = useState<{ draft?: FormDraft; error?: boolean }>();
  useEffect(() => {
    let active = true;
    getDraft(draftKey).then(
      (draft) => { if (active) setLoaded({ draft }); },
      () => { if (active) setLoaded({ error: true }); },
    );
    return () => { active = false; };
  }, [draftKey]);

  if (!loaded) return <p role="status">Opening form…</p>;
  if (loaded.error) return <p role="alert">Could not open the saved draft. Reopen this form to retry.</p>;
  return children(loaded.draft);
}

export function useFormDraft(draftKey: string, initial?: FormDraft) {
  const form = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState(initial ? "Draft saved" : "");
  const revision = useRef(0);

  function save(overrides: FormDraft = {}) {
    if (!form.current) return;
    const snapshot: FormDraft = {};
    for (const [name, value] of new FormData(form.current)) {
      if (typeof value === "string") (snapshot[name] ??= []).push(value);
    }
    const current = ++revision.current;
    void putDraft(draftKey, { ...snapshot, ...overrides }).then(
      () => { if (revision.current === current) setStatus("Draft saved"); },
      () => { if (revision.current === current) setStatus("Draft could not be saved"); },
    );
  }

  return {
    form, status, save,
    value: (name: string, fallback = "") => initial?.[name]?.[0] ?? fallback,
    checked: (name: string, fallback?: boolean, value = "on") =>
      initial ? (initial[name]?.includes(value) ?? false) : fallback,
  };
}
