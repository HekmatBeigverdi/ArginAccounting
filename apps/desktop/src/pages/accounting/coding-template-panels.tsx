import { useEffect, useMemo, useState } from "react";
import { type AccountTreeNode, type CodingTemplate } from "@argin/accounting";
import { AccountTree } from "./account-tree";
import type { Company } from "@argin/company";
import { Feedback } from "../../components/feedback";
import { useAccountingServices } from "../../composition/accounting/accounting-provider";
import {
  flattenAccountTree,
  getAccountingErrorMessage,
} from "../../features/accounting/chart-of-accounts-presenter";
import {
  codingTemplateErrorDetails,
  codingTemplateLabel,
  formatJalaliDate,
} from "../../features/accounting/coding-templates-presenter";

export function CurrentCompanyCoding({ company }: { company: Company }) {
  const { chartOfAccounts } = useAccountingServices();
  const [tree, setTree] = useState<readonly AccountTreeNode[] | null>(null);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const accounts = useMemo(() => flattenAccountTree(tree ?? []).map(({ account }) => account), [tree]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    void chartOfAccounts.getAccountTree(company.id).then(
      (nodes) => { if (active) setTree(nodes); },
      (reason) => { if (active) setError(getAccountingErrorMessage(reason)); },
    );
    return () => { active = false; };
  }, [chartOfAccounts, company.id]);

  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!tree) return <Feedback tone="info">در حال دریافت حساب‌های شرکت…</Feedback>;
  return (
    <section className="coding-templates__panel">
      <h2>کدینگ فعلی {company.legalName} · {accounts.length.toLocaleString("fa-IR")} حساب</h2>
      {accounts.length === 0 ? (
        <p>هنوز حسابی برای این شرکت ثبت نشده است. برای انتخاب الگو به «کاتالوگ» بروید.</p>
      ) : (
        <>
          <input type="search" aria-label="جست‌وجوی حساب" placeholder="کد یا نام حساب"
            value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="coa-tree-card">
            <AccountTree accounts={accounts} search={query} collapsed={collapsed} setCollapsed={setCollapsed} />
          </div>
        </>
      )}
    </section>
  );
}

export function RetiredTemplates({ busy, canRestore, onRestore }: {
  busy: boolean;
  canRestore: (item: CodingTemplate) => boolean;
  onRestore: (item: CodingTemplate) => void;
}) {
  const [pending, setPending] = useState<CodingTemplate | null>(null);
  const { codingTemplates } = useAccountingServices();
  const [items, setItems] = useState<readonly CodingTemplate[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void codingTemplates.searchTemplates(undefined, "retired").then(
      (values) => { if (active) setItems(values); },
      (reason) => { if (active) setError(codingTemplateErrorDetails(reason).summary); },
    );
    return () => { active = false; };
  }, [codingTemplates]);

  if (error) return <Feedback tone="error">{error}</Feedback>;
  if (!items) return <Feedback tone="info">در حال دریافت بایگانی…</Feedback>;
  return (
    <section className="coding-templates__panel">
      <h2>الگوهای بایگانی‌شده</h2>
      <p>این الگوها از کاتالوگ همهٔ شرکت‌ها خارج شده‌اند. حساب‌های قبلی و تاریخچهٔ استقرار حفظ شده‌اند.</p>
      {pending && (
        <div className="coding-templates__confirm" role="group" aria-label="تأیید خروج از بایگانی">
          <strong>الگوی «{pending.persianName}» به کاتالوگ همهٔ شرکت‌ها برگردد؟</strong>
          <p>همان نسخهٔ قبلی در دسترس قرار می‌گیرد. کدینگ فعلی شرکت‌ها تغییر نمی‌کند.</p>
          <div className="coding-templates__actions">
            <button className="secondary" disabled={busy} onClick={() => setPending(null)}>انصراف</button>
            <button disabled={busy} onClick={() => onRestore(pending)}>تأیید بازگردانی</button>
          </div>
        </div>
      )}
      {items.length === 0 ? <p>الگویی در بایگانی نیست.</p> : (
        <div className="coding-templates__table">
          <table>
            <thead><tr><th>نام الگو</th><th>کد</th><th>نوع فعالیت</th><th>آخرین نسخه</th><th>تاریخ بایگانی</th><th>عملیات</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.persianName}</td>
                  <td><bdi dir="ltr">{item.code}</bdi></td>
                  <td>{codingTemplateLabel(item.activityType)}</td>
                  <td>{item.latestPublishedVersion?.toLocaleString("fa-IR")}</td>
                  <td>{formatJalaliDate(item.updatedAt)}</td>
                  <td>{canRestore(item) ? (
                    <button className="secondary" disabled={busy} onClick={() => setPending(item)}>خروج از بایگانی</button>
                  ) : "بدون مجوز بازگردانی"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function RetireTemplateButton({ template, busy, onConfirm }: {
  template: CodingTemplate;
  busy: boolean;
  onConfirm: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) return (
    <button className="danger" disabled={busy} onClick={() => setConfirming(true)}>
      انتقال به بایگانی…
    </button>
  );
  return (
    <div className="coding-templates__confirm" role="group" aria-label="تأیید بایگانی الگو">
      <strong>الگوی «{template.persianName}» از کاتالوگ همهٔ شرکت‌ها خارج شود؟</strong>
      <p>حساب‌های موجود و تاریخچه تغییر نمی‌کنند. کاربر دارای مجوز انتشار می‌تواند الگو را از بایگانی به کاتالوگ برگرداند.</p>
      <div className="coding-templates__actions">
        <button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>انصراف</button>
        <button className="danger" disabled={busy} onClick={onConfirm}>تأیید و انتقال به بایگانی</button>
      </div>
    </div>
  );
}
