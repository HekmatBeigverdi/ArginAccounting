import { useEffect } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { AppShell } from "../shell/app-shell";
import { DesktopTitleBar } from "../../components/desktop/desktop-title-bar";
import { useAuthSession } from "../providers/auth-session-provider";

import { DashboardPage } from "../../pages/dashboard/dashboard-page";
import { CompanySetupPage } from "../../pages/company/company-setup-page";
import { FiscalYearsPage } from "../../pages/fiscal/fiscal-years-page";
import { NewFiscalYearPage } from "../../pages/fiscal/new-fiscal-year-page";
import { SystemDiagnosticsPage } from "../../pages/system/system-diagnostics-page";
import { UsersPage } from "../../pages/security/users-page";
import { RolesPage } from "../../pages/security/roles-page";
import { PermissionsPage } from "../../pages/security/permissions-page";
import { LoginPage } from "../../pages/security/login-page";
import { ApprovalRequestsPage } from "../../pages/approval/approval-requests-page";
import { ApprovalRequestDetailsPage } from "../../pages/approval/approval-request-details-page";
import { AuditEntriesPage } from "../../pages/audit/audit-entries-page";
import { AuditEntryDetailsPage } from "../../pages/audit/audit-entry-details-page";
import { ChartOfAccountsPage } from "../../pages/accounting/chart-of-accounts-page";
import { AccountingDimensionsPage } from "../../pages/accounting/accounting-dimensions-page";
import { AccountingReportsPage } from "../../pages/accounting/accounting-reports-page";
import { CodingTemplatesPage } from "../../pages/accounting/coding-templates-page";
import { JournalVouchersRoute } from "../../pages/accounting/journal-vouchers-route";
import { PartiesPage } from "../../pages/party/parties-page";
import { ProductsPage } from "../../pages/product/products-page";
import { WarehousesPage } from "../../pages/warehouse/warehouses-page";
import { InventoryDocumentsPage } from "../../pages/inventory/inventory-documents-page";
import { InventoryQuantityReportsPage } from "../../pages/inventory/inventory-quantity-reports-page";
import { InventoryTransferCenterPage } from "../../pages/inventory/inventory-transfer-center-page";
import { InventoryValuationWorkspacePage } from "../../pages/inventory/inventory-valuation-workspace-page";
import { PurchaseDocumentsPage } from "../../pages/purchase/purchase-documents-page";
import { PurchaseOperationalReportsPage } from "../../pages/purchase/purchase-operational-reports-page";
import { SalesDocumentsPage } from "../../pages/sales/sales-documents-page";

function LoginRoute() {
  const { session } = useAuthSession();

  return session ? <Navigate to="/dashboard" replace /> : <LoginPage />;
}

function AuthenticatedAppShell() {
  const { session } = useAuthSession();

  return session ? <AppShell /> : <Navigate to="/login" replace />;
}

function RoutedAppContent() {
  return (
    <>
      <DesktopTitleBar />
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route element={<AuthenticatedAppShell />}>
          <Route index element={<Navigate to="/login" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/security/users" element={<UsersPage />} />
          <Route path="/security/roles" element={<RolesPage />} />
          <Route path="/security/permissions" element={<PermissionsPage />} />
          <Route path="/company/setup" element={<CompanySetupPage />} />
          <Route path="/master-data/parties" element={<PartiesPage />} />
          <Route path="/master-data/products" element={<ProductsPage />} />
          <Route path="/inventory/warehouses" element={<WarehousesPage />} />
          <Route path="/inventory/documents" element={<InventoryDocumentsPage />} />
          <Route path="/inventory/reports" element={<InventoryQuantityReportsPage />} />
          <Route path="/inventory/valuation" element={<InventoryValuationWorkspacePage />} />
          <Route path="/inventory/transfer-center" element={<InventoryTransferCenterPage />} />
          <Route path="/purchases/documents" element={<PurchaseDocumentsPage />} />
          <Route path="/purchases/reports" element={<PurchaseOperationalReportsPage />} />
          <Route path="/sales/documents" element={<SalesDocumentsPage />} />
          <Route path="/fiscal/years" element={<FiscalYearsPage />} />
          <Route path="/fiscal/years/new" element={<NewFiscalYearPage />} />
          <Route path="/approval/requests" element={<ApprovalRequestsPage />} />
          <Route path="/approval/requests/:id" element={<ApprovalRequestDetailsPage />} />
          <Route path="/audit/entries" element={<AuditEntriesPage />} />
          <Route path="/audit/entries/:id" element={<AuditEntryDetailsPage />} />
          <Route path="/accounting/journal-vouchers" element={<JournalVouchersRoute />} />
          <Route path="/accounting/journal-vouchers/lifecycle" element={<JournalVouchersRoute />} />
          <Route path="/accounting/reports" element={<AccountingReportsPage />} />
          <Route path="/accounting/chart-of-accounts" element={<ChartOfAccountsPage />} />
          <Route path="/accounting/dimensions" element={<AccountingDimensionsPage />} />
          <Route path="/accounting/coding-templates" element={<CodingTemplatesPage />} />
          <Route path="/system/diagnostics" element={<SystemDiagnosticsPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Route>
      </Routes>
    </>
  );
}

export function AppRouter() {
  return (
    <HashRouter>
      <WindowResizePolicy />
      <RoutedAppContent />
    </HashRouter>
  );
}

function WindowResizePolicy() {
  const { session } = useAuthSession();

  useEffect(() => {
    if (!isTauri()) return;

    void getCurrentWindow().setResizable(session !== null).catch((error: unknown) => {
      console.error("Could not update window resize policy:", error);
    });
  }, [session]);

  return null;
}
