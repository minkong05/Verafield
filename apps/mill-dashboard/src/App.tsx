import EvidenceCorrections from "./components/EvidenceCorrections";
import { Building2, ClipboardList, FileCheck2, LayoutDashboard, LogOut, Menu, Repeat2, RotateCcw, Settings, UserCog, Users, X } from "lucide-react";
import { useState } from "react";

import SupplierDrawer from "./components/SupplierDrawer";
import ThemeToggle from "./components/ThemeToggle";
import PageState from "./components/PageState";
import CreateBatchDialog from "./components/CreateBatchDialog";
import { usesMockData } from "./data/dashboard";
import { useDashboardData } from "./hooks/useDashboardData";
import { useSupplierDetail } from "./hooks/useSupplierDetail";
import { useReviewQueue } from "./hooks/useReviewQueue";
import { usePlotOptions } from "./hooks/usePlotOptions";
import { useEvidencePacks } from "./hooks/useEvidencePacks";
import { useAuth } from "./hooks/useAuth";
import { useMill } from "./hooks/useMill";
import { useAdminMills } from "./hooks/useAdminMills";
import { useAdminUsers } from "./hooks/useAdminUsers";
import { DEMO_MILL_ID } from "./mocks/dashboard";
import EvidencePacksPage from "./pages/EvidencePacksPage";
import OverviewPage from "./pages/OverviewPage";
import RenewalsPage from "./pages/RenewalsPage";
import ReviewQueuePage from "./pages/ReviewQueuePage";
import SuppliersPage from "./pages/SuppliersPage";
import LoginPage from "./pages/LoginPage";
import SettingsPage from "./pages/SettingsPage";
import MillSelectorPage from "./pages/MillSelectorPage";
import AdminMillsPage from "./pages/AdminMillsPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import type { Batch, Mill, MillAdminUpdate, MillCreateInput, MillDashboardSupplier, RenewalStatus, User, UserCreateInput, UUID } from "./types/api";

type PageId = "overview" | "suppliers" | "review" | "packs" | "renewals" | "settings" | "mills" | "users";

const pageLabels: Record<PageId, string> = {
  overview: "Overview",
  suppliers: "Suppliers",
  review: "Review queue",
  packs: "Evidence packs",
  renewals: "Renewals",
  settings: "Settings",
  mills: "Mills",
  users: "Users",
};

const emptySuppliers: MillDashboardSupplier[] = [];
const emptyRenewals: RenewalStatus[] = [];
const emptyBatches: Batch[] = [];
const ADMIN_MILL_KEY = "tapak.admin.mill-id";

interface DashboardAppProps {
  user: User;
  millId: UUID;
  onLogout: () => void;
  onChangeMill?: () => void;
  adminMills?: Mill[];
  onCreateMill?: (values: MillCreateInput) => Promise<void>;
  onUpdateMill?: (mill: Mill, values: MillAdminUpdate) => Promise<void>;
  onOpenMill?: (millId: UUID) => void;
  adminUsers?: User[];
  usersLoading?: boolean;
  usersError?: string | null;
  onRetryUsers?: () => void;
  onCreateUser?: (values: UserCreateInput) => Promise<void>;
  onToggleUser?: (user: User) => Promise<void>;
}

function DashboardApp({ user, millId, onLogout, onChangeMill, adminMills, onCreateMill, onUpdateMill, onOpenMill, adminUsers, usersLoading, usersError, onRetryUsers, onCreateUser, onToggleUser }: DashboardAppProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<PageId>("overview");
  const [selectedSupplierId, setSelectedSupplierId] = useState<UUID | null>(null);
  const [creatingBatch, setCreatingBatch] = useState(false);
  const { data, error, loading, retry, addBatch } = useDashboardData(millId);
  const millProfile = useMill(millId);
  const plotOptions = usePlotOptions(millId, data);
  const sourcePlots = new Map(plotOptions.options?.map((option) => [option.plot.id, option]));
  const isAdmin = user.role === "admin";
  const createBatch = () => {
    plotOptions.refresh();
    setCreatingBatch(true);
  };
  const selectedSupplier = data?.suppliers.find((supplier) => supplier.household_id === selectedSupplierId) ?? null;
  const selectedRenewal = data?.renewals.find((renewal) => renewal.household_id === selectedSupplierId) ?? null;
  const supplierDetail = useSupplierDetail(selectedSupplier, selectedRenewal);
  const reviewQueue = useReviewQueue(
    isAdmin && (activePage === "overview" || activePage === "review") && Boolean(data),
    millId,
  );
  const evidencePacks = useEvidencePacks(
    (activePage === "packs" || (!isAdmin && activePage === "overview")) && Boolean(data),
    data?.batches ?? emptyBatches,
    user.email,
  );

  const openPage = (page: PageId) => {
    setActivePage(page);
    setMenuOpen(false);
  };

  const renderPage = () => {
    if (loading) {
      return <PageState kind="loading" message="Preparing supplier and compliance records." />;
    }

    if (error) {
      return <PageState kind="error" message={error} onRetry={retry} />;
    }

    if (!data) {
      return <PageState kind="empty" message="No dashboard data is available for this mill." />;
    }

    switch (activePage) {
      case "users":
        return adminUsers && adminMills && onRetryUsers && onCreateUser && onToggleUser
          ? <AdminUsersPage currentUserId={user.id} users={adminUsers} mills={adminMills} loading={Boolean(usersLoading)} error={usersError ?? null} onRetry={onRetryUsers} onCreate={onCreateUser} onToggle={onToggleUser} />
          : null;
      case "mills":
        return adminMills && onCreateMill && onUpdateMill && onOpenMill
          ? <AdminMillsPage mills={adminMills} onCreate={onCreateMill} onUpdate={onUpdateMill} onOpen={onOpenMill} />
          : null;
      case "settings":
        return <SettingsPage mill={millProfile.mill} loading={millProfile.loading} error={millProfile.error} onUpdateContact={millProfile.updateContact} />;
      case "suppliers":
        return <SuppliersPage suppliers={data.suppliers} canInspect={user.role === "admin"} onSelectSupplier={setSelectedSupplierId} />;
      case "review":
        return <ReviewQueuePage corrections={<EvidenceCorrections key={millId} millId={millId} userId={user.id} suppliers={data.suppliers} onReviewed={() => { retry(); reviewQueue.retry(); }} />} items={reviewQueue.items} loading={reviewQueue.loading} error={reviewQueue.error} onRetry={reviewQueue.retry} onSelectSupplier={setSelectedSupplierId} />;
      case "packs":
        return <EvidencePacksPage batches={data.batches} records={evidencePacks.records} loading={evidencePacks.loading} error={evidencePacks.pageError} plots={sourcePlots} plotError={plotOptions.error} onRecheck={plotOptions.refresh} onReview={isAdmin ? () => openPage("review") : undefined} onGenerate={(batch) => { void evidencePacks.generate(batch).finally(plotOptions.refresh); }} onCreate={createBatch} />;
      case "renewals":
        return <RenewalsPage suppliers={data.suppliers} renewals={data.renewals} />;
      default:
        return <OverviewPage suppliers={data.suppliers} renewals={data.renewals} batches={data.batches}
          usingMocks={usesMockData} review={isAdmin ? reviewQueue : null} packRecords={evidencePacks.records}
          packLoading={evidencePacks.loading} packError={evidencePacks.pageError} plots={sourcePlots}
          plotError={plotOptions.error} onCreate={createBatch} onReview={() => openPage("review")}
          onOpenSupplier={setSelectedSupplierId} onViewSuppliers={() => openPage("suppliers")}
          onViewPacks={() => openPage("packs")} onViewRenewals={() => openPage("renewals")} />;
    }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar${menuOpen ? " sidebar--open" : ""}`}>
        <div className="sidebar__header">
          <a className="brand" href="#" aria-label="TAPAK dashboard home">
            <span className="brand__mark">T</span>
            <span>TAPAK</span>
          </a>
          <button
            aria-label="Close navigation"
            className="icon-button sidebar__close"
            type="button"
            onClick={() => setMenuOpen(false)}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <nav className="navigation" aria-label="Main navigation">
          <p className="navigation__label">Workspace</p>
          <button className={`navigation__item${activePage === "overview" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("overview")}>
            <LayoutDashboard aria-hidden="true" />
            Overview
          </button>
          <button className={`navigation__item${activePage === "suppliers" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("suppliers")}>
            <Users aria-hidden="true" />
            Suppliers
          </button>
          {user.role === "admin" && <button className={`navigation__item${activePage === "review" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("review")}>
            <ClipboardList aria-hidden="true" />
            Review queue
          </button>}
          <button className={`navigation__item${activePage === "packs" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("packs")}>
            <FileCheck2 aria-hidden="true" />
            Evidence packs
          </button>
          <button className={`navigation__item${activePage === "renewals" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("renewals")}>
            <RotateCcw aria-hidden="true" />
            Renewals
          </button>
          <button className={`navigation__item${activePage === "settings" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("settings")}>
            <Settings aria-hidden="true" />
            Settings
          </button>
          {isAdmin && <p className="navigation__label navigation__label--group">Administration</p>}
          {onChangeMill && <button className="navigation__item" type="button" onClick={onChangeMill}><Repeat2 aria-hidden="true" />Change mill</button>}
          {user.role === "admin" && <button className={`navigation__item${activePage === "mills" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("mills")}><Building2 aria-hidden="true" />Manage mills</button>}
          {user.role === "admin" && <button className={`navigation__item${activePage === "users" ? " navigation__item--active" : ""}`} type="button" onClick={() => openPage("users")}><UserCog aria-hidden="true" />Manage users</button>}
        </nav>

        <div className="sidebar__profile">
          <span className="avatar">{user.email.slice(0, 2).toUpperCase()}</span>
          <span className="sidebar__account">
            <strong>{millProfile.mill?.name ?? (user.role === "admin" ? "Admin account" : "Mill account")}</strong>
            <small>{user.email}</small>
          </span>
          <button className="icon-button" type="button" aria-label="Sign out" title="Sign out" onClick={onLogout}><LogOut aria-hidden="true" /></button>
        </div>
      </aside>

      {menuOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          type="button"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="workspace">
        <header className="topbar">
          <div className="topbar__start">
            <button
              aria-label="Open navigation"
              className="icon-button menu-button"
              type="button"
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden="true" />
            </button>
            <span className="breadcrumb">{millProfile.mill?.name ?? "Mill workspace"}</span>
            <span className="breadcrumb__separator">/</span>
            <strong>{pageLabels[activePage]}</strong>
          </div>
          <div className="topbar__actions">
            <ThemeToggle />
          </div>
        </header>

        <main className="page-content" key={activePage} tabIndex={0} aria-label={pageLabels[activePage]}>{renderPage()}</main>
      </div>
      <SupplierDrawer
        adminEmail={user.role === "admin" ? user.email : undefined}
        onCheckSaved={() => { supplierDetail.retry(); retry(); reviewQueue.retry(); }}
        detail={supplierDetail.detail}
        error={supplierDetail.error}
        loading={supplierDetail.loading}
        supplier={selectedSupplier}
        onClose={() => setSelectedSupplierId(null)}
      />
      {creatingBatch && <CreateBatchDialog
        plots={plotOptions.options}
        loadError={plotOptions.error}
        onRetry={plotOptions.refresh}
        millId={millId}
        suppliers={data?.suppliers ?? emptySuppliers}
        renewals={data?.renewals ?? emptyRenewals}
        onClose={() => setCreatingBatch(false)}
        onCreated={addBatch}
        createdBy={user.email}
      />}
    </div>
  );
}

function App() {
  const auth = useAuth();
  const [adminMillId, setAdminMillId] = useState<UUID | null>(() => sessionStorage.getItem(ADMIN_MILL_KEY));
  const adminMills = useAdminMills(auth.user?.role === "admin");
  const adminUsers = useAdminUsers(auth.user?.role === "admin");

  const selectAdminMill = (millId: UUID) => {
    sessionStorage.setItem(ADMIN_MILL_KEY, millId);
    setAdminMillId(millId);
  };

  const clearAdminMill = () => {
    sessionStorage.removeItem(ADMIN_MILL_KEY);
    setAdminMillId(null);
  };

  const signOut = () => {
    clearAdminMill();
    auth.signOut();
  };

  if (auth.loading) {
    return <main className="auth-page"><PageState kind="loading" message="Restoring your session." /></main>;
  }

  if (!auth.user) {
    return <LoginPage error={auth.error} submitting={auth.submitting} onSubmit={auth.signIn} />;
  }

  if (auth.user.role === "admin" && !adminMillId) {
    return <MillSelectorPage mills={adminMills.mills} loading={adminMills.loading} error={adminMills.error} onRetry={adminMills.retry} onSelect={selectAdminMill} onLogout={signOut} onCreate={adminMills.create} />;
  }

  const millId = auth.user.mill_id ?? adminMillId ?? (usesMockData ? DEMO_MILL_ID : null);

  if (!millId) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div><p className="eyebrow">Mill workspace</p><h1>No mill available</h1><p className="text-muted">This account is not assigned to a mill. Contact a TAPAK administrator.</p></div>
          <button className="button button--secondary" type="button" onClick={signOut}>Sign out</button>
        </section>
      </main>
    );
  }

  return <DashboardApp
    key={millId}
    user={auth.user}
    millId={millId}
    onLogout={signOut}
    onChangeMill={auth.user.role === "admin" ? clearAdminMill : undefined}
    adminMills={auth.user.role === "admin" ? adminMills.mills : undefined}
    onCreateMill={auth.user.role === "admin" ? adminMills.create : undefined}
    onUpdateMill={auth.user.role === "admin" ? adminMills.update : undefined}
    onOpenMill={auth.user.role === "admin" ? selectAdminMill : undefined}
    adminUsers={auth.user.role === "admin" ? adminUsers.users : undefined}
    usersLoading={adminUsers.loading}
    usersError={adminUsers.error}
    onRetryUsers={auth.user.role === "admin" ? adminUsers.retry : undefined}
    onCreateUser={auth.user.role === "admin" ? adminUsers.create : undefined}
    onToggleUser={auth.user.role === "admin" ? adminUsers.toggle : undefined}
  />;
}

export default App;
