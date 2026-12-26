import { useCallback, useEffect, useState } from "react";

import { loadPlotOptions, type PlotOption } from "../data/batches";
import type { DashboardData } from "../data/dashboard";
import type { UUID } from "../types/api";

export function usePlotOptions(millId: UUID, data: DashboardData | null) {
  const [options, setOptions] = useState<PlotOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const suppliers = data?.suppliers;
  const renewals = data?.renewals;

  useEffect(() => {
    if (!suppliers || !renewals) return;
    let active = true;
    setOptions(null);
    setError(null);
    loadPlotOptions(millId, suppliers, renewals)
      .then((result) => { if (active) setOptions(result); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not check plots.");
      });
    return () => { active = false; };
  }, [millId, suppliers, renewals, attempt]);

  return { options, error, refresh };
}
