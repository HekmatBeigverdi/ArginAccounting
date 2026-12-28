import { useLocation, useSearchParams } from "react-router";

import { JournalVoucherTracePage } from "./journal-voucher-trace-page";
import { JournalVouchersLifecyclePage } from "./journal-vouchers-lifecycle-page";
import { JournalVouchersPage } from "./journal-vouchers-page";

export function JournalVouchersRoute() {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const tracedVoucherId = searchParams.get("voucherId")?.trim() ?? "";
  const fromReports = searchParams.get("from") === "accounting-reports";

  if (fromReports && tracedVoucherId) {
    return <JournalVoucherTracePage />;
  }

  if (pathname.endsWith("/lifecycle")) {
    return <JournalVouchersLifecyclePage />;
  }

  return <JournalVouchersPage />;
}
