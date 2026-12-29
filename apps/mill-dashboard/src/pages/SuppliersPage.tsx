import { ArrowRight, Check, Clock3, Search, Snowflake } from "lucide-react";
import { useMemo, useState } from "react";

import type { MillDashboardStatus, MillDashboardSupplier, UUID } from "../types/api";

interface SuppliersPageProps {
  suppliers: MillDashboardSupplier[];
  canInspect: boolean;
  onSelectSupplier: (householdId: UUID) => void;
}

const statusLabels: Record<MillDashboardStatus, string> = {
  cleared: "Cleared",
  pending: "Pending",
  frozen: "Frozen",
};

const statusFilters = [
  { value: "all", label: "All" },
  { value: "cleared", label: "Cleared", icon: Check },
  { value: "pending", label: "Pending", icon: Clock3 },
  { value: "frozen", label: "Frozen", icon: Snowflake },
] as const;

function SuppliersPage({ suppliers: supplierRecords, canInspect, onSelectSupplier }: SuppliersPageProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<MillDashboardStatus | "all">("all");

  const suppliers = useMemo(
    () =>
      supplierRecords.filter((supplier) => {
        const matchesQuery = `${supplier.name} ${supplier.district}`
          .toLowerCase()
          .includes(query.toLowerCase());
        return matchesQuery && (status === "all" || supplier.status === status);
      }),
    [query, status, supplierRecords],
  );

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Suppliers</h1>
        </div>
      </header>

      <section className="data-panel supplier-directory">
        <header className="table-toolbar">
          <label className="table-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Search suppliers</span>
            <input
              value={query}
              placeholder="Search name or district"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="dashboard-filters" role="group" aria-label="Filter by status">
            {statusFilters.map((option) => {
              const Icon = "icon" in option ? option.icon : undefined;
              return <button className="dashboard-filter" key={option.value} type="button"
                aria-pressed={option.value === status} onClick={() => setStatus(option.value)}>
                {Icon && <Icon aria-hidden="true" />}{option.label}
              </button>;
            })}
          </div>
        </header>
        <div className="table-scroll">
          <table className={`data-table${canInspect ? " data-table--interactive" : ""}`}>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>District</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((supplier) => (
                  <tr key={supplier.household_id}>
                    <td className="data-table__primary">{canInspect
                      ? <button className="text-button supplier-link" type="button" onClick={() => onSelectSupplier(supplier.household_id)}>
                        {supplier.name} <ArrowRight aria-hidden="true" />
                      </button>
                      : supplier.name}</td>
                    <td>{supplier.district}</td>
                    <td>
                      <span className={`status status--${supplier.status}`}>
                        {statusLabels[supplier.status]}
                      </span>
                    </td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
        {suppliers.length === 0 && <p className="panel-empty">No suppliers match the filters.</p>}
      </section>
    </>
  );
}

export default SuppliersPage;
