import { type CSSProperties, type Dispatch, type ReactNode, type SetStateAction, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Account, AccountLevel } from "@argin/accounting";
import { Badge } from "../../components/data-display";
import { Button } from "../../components/forms";
import { accountLevelLabels } from "../../features/accounting/chart-of-accounts-presenter";
import "./chart-of-accounts-page.css";

interface AccountTreeRow {
  readonly account: Account;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly isExpanded: boolean;
}

type AccountTreeStyle = CSSProperties & { "--coa-depth": number };
function accountLevelInitial(level: AccountLevel): string {
  if (level === "group") return "گ";
  if (level === "general") return "ک";
  return "م";
}

function accountLevelTone(level: AccountLevel): "info" | "warning" | "neutral" {
  if (level === "group") return "info";
  if (level === "general") return "warning";
  return "neutral";
}

function AccountTitle({ account }: { account: Account }) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);

  function schedule(visible: boolean, delay: number) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(visible), delay);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open || !anchor.current || !tooltip.current) return;
    const target = anchor.current.getBoundingClientRect();
    const card = tooltip.current;
    const gap = 8;
    const top = target.bottom + gap + card.offsetHeight <= window.innerHeight - gap
      ? target.bottom + gap
      : target.top - gap - card.offsetHeight;
    card.style.top = Math.max(gap, top) + "px";
    card.style.left = Math.max(gap, Math.min(target.right - card.offsetWidth,
      window.innerWidth - card.offsetWidth - gap)) + "px";

    function dismiss() {
      window.clearTimeout(timer.current);
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") dismiss();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open, account]);

  return (
    <div
      ref={anchor}
      className="coa-tree__title"
      tabIndex={0}
      aria-describedby={open ? id : undefined}
      onMouseEnter={() => schedule(true, 180)}
      onMouseLeave={() => schedule(false, 130)}
      onFocus={() => schedule(true, 0)}
      onBlur={() => schedule(false, 0)}
    >
      <code dir="ltr">{account.code}</code>
      <strong>{account.name}</strong>
      {open && createPortal(
        <div
          ref={tooltip}
          id={id}
          role="tooltip"
          dir="rtl"
          className="coa-account-tooltip"
          onMouseEnter={() => window.clearTimeout(timer.current)}
        >
          <div className="coa-account-tooltip__heading">
            <strong>{account.name}</strong>
            <Badge tone={accountLevelTone(account.level)}>{accountLevelLabels[account.level]}</Badge>
          </div>
          {account.englishName?.trim() && (
            <div className="coa-account-tooltip__english" dir="ltr" lang="en">
              {account.englishName.trim()}
            </div>
          )}
          <dl>
            <dt>مانده عادی</dt>
            <dd>{account.normalBalance === "debit" ? "بدهکار" : "بستانکار"}</dd>
            <dt>ثبت مستقیم</dt>
            <dd>{account.postingAllowed ? "قابل ثبت" : "غیرقابل ثبت"}</dd>
            <dt>وضعیت</dt>
            <dd>{account.status === "active" ? "فعال" : "غیرفعال"}</dd>
          </dl>
        </div>,
        document.body,
      )}
    </div>
  );
}

function accountMatches(
  account: Account,
  text: string,
  statusFilter: "" | Account["status"],
): boolean {
  return (
    (statusFilter === "" || account.status === statusFilter) &&
    (text.length === 0 ||
      account.code.toLocaleLowerCase("fa").includes(text) ||
      account.name.toLocaleLowerCase("fa").includes(text) ||
      (account.englishName ?? "").toLocaleLowerCase().includes(text))
  );
}

function buildVisibleTreeRows(
  accounts: readonly Account[],
  collapsed: ReadonlySet<string>,
  search: string,
  statusFilter: "" | Account["status"],
): readonly AccountTreeRow[] {
  const byParent = new Map<string | null, Account[]>();
  for (const account of accounts) {
    const siblings = byParent.get(account.parentId) ?? [];
    siblings.push(account);
    byParent.set(account.parentId, siblings);
  }
  const text = search.trim().toLocaleLowerCase("fa");
  const filtering = text.length > 0 || statusFilter !== "";
  const visibleIds = new Set<string>();

  if (filtering) {
    const byId = new Map(
      accounts.map((account) => [account.id, account] as const),
    );
    for (const account of accounts) {
      if (!accountMatches(account, text, statusFilter)) continue;
      let current: Account | undefined = account;
      while (current) {
        visibleIds.add(current.id);
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
    }
  }

  const rows: AccountTreeRow[] = [];
  const visit = (parentId: string | null, depth: number): void => {
    for (const account of byParent.get(parentId) ?? []) {
      if (filtering && !visibleIds.has(account.id)) continue;
      const children = byParent.get(account.id) ?? [];
      const hasChildren = children.some(
        (child) => !filtering || visibleIds.has(child.id),
      );
      const isExpanded = filtering || !collapsed.has(account.id);
      rows.push({ account, depth, hasChildren, isExpanded });
      if (hasChildren && isExpanded) visit(account.id, depth + 1);
    }
  };
  visit(null, 0);
  return rows;
}

export function AccountTree({
  accounts, search, statusFilter = "", collapsed, setCollapsed, renderActions, details = "inline",
}: {
  accounts: readonly Account[];
  search: string;
  statusFilter?: "" | Account["status"];
  collapsed: ReadonlySet<string>;
  setCollapsed: Dispatch<SetStateAction<ReadonlySet<string>>>;
  renderActions?: (account: Account) => ReactNode;
  details?: "inline" | "tooltip";
}) {
  const treeRows = useMemo(
    () => buildVisibleTreeRows(accounts, collapsed, search, statusFilter),
    [accounts, collapsed, search, statusFilter],
  );
  function toggleNode(accountId: string): void {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  }

  function expandAll(): void {
    setCollapsed(new Set());
  }
  function collapseAll(): void {
    setCollapsed(
      new Set(
        accounts
          .filter((account) => account.level !== "subsidiary")
          .map((account) => account.id),
      ),
    );
  }

  return (
    <>
      <div className="coa-tree-card__title">
        <div>
          <h2>ساختار حساب‌ها</h2>
          <p>
            شاخه‌ها را باز یا بسته کنید؛ در جست‌وجو مسیر والد حساب‌های منطبق
            حفظ می‌شود.
          </p>
        </div>
        <div className="coa-tree-card__controls">
          <Badge tone="info">
            {treeRows.length.toLocaleString("fa-IR")} ردیف
          </Badge>
          <Button type="button" compact onClick={expandAll}>
            بازکردن همه
          </Button>
          <Button type="button" compact onClick={collapseAll}>
            بستن همه
          </Button>
        </div>
      </div>
      <div className="coa-tree" role="tree" aria-label="درخت حساب‌ها">
        {treeRows.map(({ account, depth, hasChildren, isExpanded }) => (
          <article
            key={account.id}
            className={`coa-tree__row coa-tree__row--${account.level} ${account.status === "inactive" ? "coa-tree__row--inactive" : ""}`}
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={hasChildren ? isExpanded : undefined}
            style={{ "--coa-depth": depth } as AccountTreeStyle}
          >
            <div className="coa-tree__identity">
              <span className="coa-tree__rail" aria-hidden="true" />
              {hasChildren ? (
                <button
                  type="button"
                  className="coa-tree__toggle"
                  aria-label={
                    isExpanded
                      ? `بستن شاخه ${account.name}`
                      : `باز کردن شاخه ${account.name}`
                  }
                  onClick={() => toggleNode(account.id)}
                >
                  {isExpanded ? "−" : "+"}
                </button>
              ) : (
                <span className="coa-tree__leaf" aria-hidden="true">
                  •
                </span>
              )}
              <span
                className={`coa-tree__level-marker coa-tree__level-marker--${account.level}`}
                aria-hidden="true"
              >
                {accountLevelInitial(account.level)}
              </span>
              {details === "tooltip" ? (
                <AccountTitle account={account} />
              ) : (
                <div className="coa-tree__title">
                  <code dir="ltr">{account.code}</code>
                  <strong title={account.name}>{account.name}</strong>
                  {account.englishName?.trim() && (
                    <small dir="ltr" lang="en" title={account.englishName}>
                      ({account.englishName.trim()})
                    </small>
                  )}
                </div>
              )}
            </div>
            {details === "inline" ? (
              <div className="coa-tree__meta">
                <Badge tone={accountLevelTone(account.level)}>{accountLevelLabels[account.level]}</Badge>
                <span>{account.normalBalance === "debit" ? "بدهکار" : "بستانکار"}</span>
                {account.postingAllowed ? (
                  <Badge tone="success">قابل ثبت</Badge>
                ) : (
                  <span className="coa-tree__posting-muted">غیرقابل ثبت</span>
                )}
                <Badge tone={account.status === "active" ? "success" : "neutral"}>
                  {account.status === "active" ? "فعال" : "غیرفعال"}
                </Badge>
              </div>
            ) : account.status === "inactive" && <Badge tone="neutral">غیرفعال</Badge>}
            {renderActions?.(account)}
          </article>
        ))}
        {treeRows.length === 0 ? (
          <div className="coa-empty">
            حسابی مطابق فیلترهای فعلی وجود ندارد.
          </div>
        ) : null}
      </div>
    </>
  );
}
