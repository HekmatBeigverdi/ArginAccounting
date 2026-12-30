import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  chartOfAccountsPermissions,
  type Account,
  type AccountCodingSettings,
  type AccountLevel,
  type AccountNature,
  type AccountStatementType,
  type NormalBalance,
} from "@argin/accounting";
import type { Company } from "@argin/company";
import { SqliteCompanyRepository } from "@argin/company-tauri";
import { getDesktopDatabase } from "@argin/database-tauri";

import { useAuthSession } from "../../app/providers/auth-session-provider";
import { ConfirmationDialog } from "../../components/confirmation-dialog";
import { Badge } from "../../components/data-display";
import { Feedback } from "../../components/feedback";
import { RefreshButton } from "../../components/actions/refresh-button";
import { Button, Field, Input, Select } from "../../components/forms";
import { Page, Panel, Toolbar } from "../../components/layout";
import { useAccountingServices } from "../../composition/accounting/accounting-provider";
import {
  flattenAccountTree,
  getAccountingErrorMessage,
  getCodingLengthWarning,
} from "../../features/accounting/chart-of-accounts-presenter";

import { AccountTree } from "./account-tree";
import "./accounting-workspace.css";
import "./chart-of-accounts-page.css";

interface AccountDraft {
  level: AccountLevel;
  parentId: string;
  code: string;
  name: string;
  englishName: string;
  nature: AccountNature;
  normalBalance: NormalBalance;
  statementType: AccountStatementType;
  postingAllowed: boolean;
}

type CodingLengthField = keyof Pick<
  AccountCodingSettings,
  "groupCodeLength" | "generalCodeLength" | "subsidiaryCodeLength"
>;

const codingLengthFields: readonly [CodingLengthField, string][] = [
  ["groupCodeLength", "طول کد گروه"],
  ["generalCodeLength", "طول کد کل"],
  ["subsidiaryCodeLength", "طول کد معین"],
];

const emptyDraft: AccountDraft = {
  level: "group",
  parentId: "",
  code: "",
  name: "",
  englishName: "",
  nature: "uncontrolled",
  normalBalance: "debit",
  statementType: "balance_sheet",
  postingAllowed: false,
};

function childAccountLevel(parent?: Account): AccountLevel {
  if (!parent) return "group";
  return parent.level === "group" ? "general" : "subsidiary";
}

export function ChartOfAccountsPage() {
  const { chartOfAccounts } = useAccountingServices();
  const { session } = useAuthSession();
  const [companies, setCompanies] = useState<readonly Company[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [accounts, setAccounts] = useState<readonly Account[]>([]);
  const [settings, setSettings] = useState<AccountCodingSettings | null>(null);
  const [lengthWarning, setLengthWarning] = useState("");
  const [draft, setDraft] = useState<AccountDraft>(emptyDraft);
  const [editing, setEditing] = useState<Account | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | Account["status"]>("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const permissions = useMemo(
    () => new Set(session?.user.permissions ?? []),
    [session],
  );
  const can = useCallback(
    (permission: string) =>
      permissions.has("system.full-access") || permissions.has(permission),
    [permissions],
  );

  useEffect(() => {
    void getDesktopDatabase()
      .then((database) => new SqliteCompanyRepository(database).findAll())
      .then((values) => {
        setCompanies(values);
        setCompanyId((current) => current || values[0]?.id || "");
      })
      .catch((reason: unknown) => setError(getAccountingErrorMessage(reason)));
  }, []);

  const reload = useCallback(async () => {
    if (companyId.length === 0) {
      setAccounts([]);
      setSettings(null);
      setLengthWarning("");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let loadedSettings: AccountCodingSettings;
      try {
        loadedSettings = await chartOfAccounts.getCodingSettings(companyId);
      } catch (reason) {
        if (
          can(chartOfAccountsPermissions.manageSettings) &&
          reason !== null &&
          typeof reason === "object" &&
          "code" in reason &&
          reason.code === "CODING_SETTINGS_NOT_FOUND"
        ) {
          loadedSettings =
            await chartOfAccounts.saveDefaultCodingSettings(companyId);
        } else {
          throw reason;
        }
      }
      const tree = await chartOfAccounts.getAccountTree(companyId);
      setSettings(loadedSettings);
      const loadedAccounts = flattenAccountTree(tree).map(({ account }) => account);
      setAccounts(loadedAccounts);
      setLengthWarning(getCodingLengthWarning(loadedAccounts, loadedSettings));
    } catch (reason) {
      setError(getAccountingErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, [can, chartOfAccounts, companyId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const groupCount = accounts.filter(
    (account) => account.level === "group",
  ).length;
  const generalCount = accounts.filter(
    (account) => account.level === "general",
  ).length;
  const subsidiaryCount = accounts.filter(
    (account) => account.level === "subsidiary",
  ).length;

  function startCreate(parent?: Account): void {
    const level = childAccountLevel(parent);
    setEditing(null);
    setDraft({
      ...emptyDraft,
      level,
      parentId: parent?.id ?? "",
      postingAllowed: level === "subsidiary",
    });
    setMessage("");
    setError("");
  }

  function startEdit(account: Account): void {
    setEditing(account);
    setDraft({
      level: account.level,
      parentId: account.parentId ?? "",
      code: account.code,
      name: account.name,
      englishName: account.englishName ?? "",
      nature: account.nature,
      normalBalance: account.normalBalance,
      statementType: account.statementType,
      postingAllowed: account.postingAllowed,
    });
    setMessage("");
    setError("");
  }

  async function submitAccount(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (companyId.length === 0) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const values = {
        parentId: draft.parentId || null,
        level: draft.level,
        code: draft.code,
        name: draft.name,
        englishName: draft.englishName || null,
        nature: draft.nature,
        normalBalance: draft.normalBalance,
        statementType: draft.statementType,
        postingAllowed: draft.level === "subsidiary" && draft.postingAllowed,
      };
      if (editing === null) {
        await chartOfAccounts.createAccount({ companyId, ...values });
        setMessage("حساب جدید با موفقیت ایجاد شد.");
      } else {
        await chartOfAccounts.updateAccount({
          companyId,
          accountId: editing.id,
          expectedVersion: editing.version,
          changes: values,
        });
        setMessage("تغییرات حساب ذخیره شد.");
      }
      setEditing(null);
      setDraft(emptyDraft);
      await reload();
    } catch (reason) {
      setError(getAccountingErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(account: Account): Promise<void> {
    const nextStatus = account.status === "active" ? "inactive" : "active";

    setBusy(true);
    setError("");
    try {
      await chartOfAccounts.setAccountStatus(
        companyId,
        account.id,
        nextStatus,
        account.version,
      );
      setMessage(
        nextStatus === "active" ? "حساب فعال شد." : "حساب غیرفعال شد.",
      );
      await reload();
    } catch (reason) {
      setError(getAccountingErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount(account: Account): Promise<void> {
    if (busy) return;
    setDeleteError("");
    setBusy(true);
    setError("");
    try {
      await chartOfAccounts.deleteAccount({
        companyId,
        accountId: account.id,
        expectedVersion: account.version,
      });
      setPendingDelete(null);
      if (editing?.id === account.id) {
        startCreate();
      } else if (draft.parentId === account.id) {
        setDraft((current) => ({ ...current, parentId: "" }));
      }
      setMessage("حساب حذف شد.");
      await reload();
    } catch (reason) {
      setDeleteError(getAccountingErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (settings === null) return;
    setMessage("");
    setBusy(true);
    setError("");
    try {
      const updated = await chartOfAccounts.updateCodingSettings({
        ...settings,
        expectedVersion: settings.version,
      });
      setSettings(updated);
      setLengthWarning(getCodingLengthWarning(accounts, updated));
      setMessage("تنظیمات کدینگ ذخیره شد.");
    } catch (reason) {
      setError(getAccountingErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page className="accounting-workspace coa-page" lang="fa" dir="rtl">
      <header className="accounting-workspace__header">
        <div>
          <p className="accounting-workspace__eyebrow">
            حسابداری / اطلاعات پایه
          </p>
          <h1>درخت حساب‌ها</h1>
          <p>
            ساختار گروه، کل و معین را با نمای سلسله‌مراتبی یکپارچه مدیریت کنید.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={!can(chartOfAccountsPermissions.create) || companyId === ""}
          onClick={() => startCreate()}
        >
          + حساب گروه جدید
        </Button>
      </header>
      <Toolbar className="accounting-workspace__toolbar coa-toolbar">
        <Field label="جست‌وجو" className="coa-toolbar__search">
          <Input
            value={search}
            placeholder="کد، عنوان فارسی یا انگلیسی"
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        <Field label="وضعیت" className="coa-toolbar__status">
          <Select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as "" | Account["status"])
            }
          >
            <option value="">همه</option>
            <option value="active">فعال</option>
            <option value="inactive">غیرفعال</option>
          </Select>
        </Field>
        <RefreshButton
          onClick={() => void reload()}
          busy={busy}
        />
      </Toolbar>
      {companies.length === 0 && !busy ? (
        <Feedback tone="warning">
          ابتدا از بخش «شرکت‌ها و شعب» یک شرکت ایجاد کنید.
        </Feedback>
      ) : null}
      {lengthWarning && <Feedback tone="warning">{lengthWarning}</Feedback>}
      {error ? <Feedback tone="error">{error}</Feedback> : null}
      {message ? <Feedback tone="success">{message}</Feedback> : null}
      <div className="coa-summary" aria-label="خلاصه ساختار حساب‌ها">
        <Panel className="coa-summary__item">
          <span>کل حساب‌ها</span>
          <strong>{accounts.length.toLocaleString("fa-IR")}</strong>
        </Panel>
        <Panel className="coa-summary__item coa-summary__item--group">
          <span>گروه</span>
          <strong>{groupCount.toLocaleString("fa-IR")}</strong>
        </Panel>
        <Panel className="coa-summary__item coa-summary__item--general">
          <span>کل</span>
          <strong>{generalCount.toLocaleString("fa-IR")}</strong>
        </Panel>
        <Panel className="coa-summary__item coa-summary__item--subsidiary">
          <span>معین</span>
          <strong>{subsidiaryCount.toLocaleString("fa-IR")}</strong>
        </Panel>
      </div>
      <div className="coa-layout">
        <Panel className="coa-tree-card">
          <AccountTree accounts={accounts} search={search} statusFilter={statusFilter}
            details="tooltip"
            collapsed={collapsed} setCollapsed={setCollapsed}
            renderActions={(account) => (
                <div className="coa-tree__actions">
                  {account.level !== "subsidiary" &&
                  can(chartOfAccountsPermissions.create) ? (
                    <Button
                      type="button"
                      compact
                      onClick={() => startCreate(account)}
                    >
                      + زیرحساب
                    </Button>
                  ) : null}
                  {can(chartOfAccountsPermissions.update) ? (
                    <Button
                      type="button"
                      compact
                      onClick={() => startEdit(account)}
                    >
                      ویرایش
                    </Button>
                  ) : null}
                  {can(chartOfAccountsPermissions.changeStatus) ? (
                    <Button
                      type="button"
                      compact
                      onClick={() => void toggleStatus(account)}
                    >
                      {account.status === "active" ? "غیرفعال" : "فعال"}
                    </Button>
                  ) : null}
                  {can(chartOfAccountsPermissions.delete) ? (
                    <Button
                      type="button"
                      compact
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setMessage("");
                        setError("");
                        setDeleteError("");
                        setPendingDelete(account);
                      }}
                    >
                      حذف
                    </Button>
                  ) : null}
                </div>
            )}
          />
        </Panel>
        <aside className="coa-side">
          <Panel className="coa-card">
            <form
              className="coa-form"
              onSubmit={(event) => void submitAccount(event)}
            >
              <div className="coa-card__title">
                <div>
                  <h2>{editing === null ? "تعریف حساب" : "ویرایش حساب"}</h2>
                  <p>
                    {editing === null
                      ? "حساب جدید را در سطح مناسب ایجاد کنید."
                      : "مشخصات حساب انتخاب‌شده را اصلاح کنید."}
                  </p>
                </div>
                {editing ? (
                  <Button
                    type="button"
                    compact
                    variant="ghost"
                    onClick={() => {
                      setEditing(null);
                      setDraft(emptyDraft);
                    }}
                  >
                    انصراف
                  </Button>
                ) : null}
              </div>
              <Field label="سطح حساب">
                <Select
                  value={draft.level}
                  disabled={editing !== null || draft.parentId !== ""}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      level: event.target.value as AccountLevel,
                    }))
                  }
                >
                  <option value="group">گروه</option>
                  <option value="general">کل</option>
                  <option value="subsidiary">معین</option>
                </Select>
              </Field>
              {draft.level !== "group" ? (
                <Field label="حساب والد">
                  <Select
                    required
                    value={draft.parentId}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        parentId: event.target.value,
                      }))
                    }
                  >
                    <option value="">انتخاب کنید</option>
                    {accounts
                      .filter(
                        (account) =>
                          account.level ===
                          (draft.level === "general" ? "group" : "general"),
                      )
                      .map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.code} — {account.name}
                        </option>
                      ))}
                  </Select>
                </Field>
              ) : null}
              <div className="coa-fields-row">
                <Field label="کد حساب">
                  <Input
                    required
                    inputMode="numeric"
                    dir="ltr"
                    value={draft.code}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        code: event.target.value,
                      }))
                    }
                  />
                </Field>
                <Field label="عنوان فارسی">
                  <Input
                    required
                    value={draft.name}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                  />
                </Field>
              </div>
              <Field label="عنوان انگلیسی (اختیاری)">
                <Input
                  dir="ltr"
                  value={draft.englishName}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      englishName: event.target.value,
                    }))
                  }
                />
              </Field>
              <div className="coa-fields-row">
                <Field label="ماهیت">
                  <Select
                    value={draft.nature}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        nature: event.target.value as AccountNature,
                      }))
                    }
                  >
                    <option value="uncontrolled">کنترل‌نشده</option>
                    <option value="debit">بدهکار</option>
                    <option value="credit">بستانکار</option>
                    <option value="strict_debit">صرفاً بدهکار</option>
                    <option value="strict_credit">صرفاً بستانکار</option>
                  </Select>
                </Field>
                <Field label="مانده عادی">
                  <Select
                    value={draft.normalBalance}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        normalBalance: event.target.value as NormalBalance,
                      }))
                    }
                  >
                    <option value="debit">بدهکار</option>
                    <option value="credit">بستانکار</option>
                  </Select>
                </Field>
              </div>
              <Field label="صورت مالی">
                <Select
                  value={draft.statementType}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      statementType: event.target.value as AccountStatementType,
                    }))
                  }
                >
                  <option value="balance_sheet">ترازنامه</option>
                  <option value="income_statement">سود و زیان</option>
                  <option value="memorandum">انتظامی</option>
                </Select>
              </Field>
              {draft.level === "subsidiary" ? (
                <label className="coa-check">
                  <input
                    type="checkbox"
                    checked={draft.postingAllowed}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        postingAllowed: event.target.checked,
                      }))
                    }
                  />{" "}
                  ثبت سند روی این حساب مجاز باشد
                </label>
              ) : null}
              <Button
                variant="primary"
                type="submit"
                disabled={
                  busy ||
                  (editing === null
                    ? !can(chartOfAccountsPermissions.create)
                    : !can(chartOfAccountsPermissions.update))
                }
              >
                {busy
                  ? "در حال انجام…"
                  : editing === null
                    ? "ایجاد حساب"
                    : "ذخیره تغییرات"}
              </Button>
            </form>
          </Panel>
          {settings ? (
            <Panel className="coa-card">
              <form
                className="coa-form"
                onSubmit={(event) => void saveSettings(event)}
              >
                <div className="coa-card__title">
                  <div>
                    <h2>تنظیمات کدینگ</h2>
                    <p>طول کامل هر کد را با احتساب پیشوند والد وارد کنید.</p>
                  </div>
                  <Badge>نسخه {settings.version.toLocaleString("fa-IR")}</Badge>
                </div>
                <div className="coa-settings-grid">
                  {codingLengthFields.map(([field, label]) => (
                    <Field key={field} label={label}>
                      <Input
                        type="number"
                        min={1}
                        max={30}
                        value={settings[field]}
                        onChange={(event) =>
                          setSettings({
                            ...settings,
                            [field]: Number(event.target.value),
                          })
                        }
                      />
                    </Field>
                  ))}
                </div>
                <label className="coa-check">
                  <input
                    type="checkbox"
                    checked={settings.enforceHierarchicalCodes}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        enforceHierarchicalCodes: event.target.checked,
                      })
                    }
                  />{" "}
                  الزام پیشوند سلسله‌مراتبی
                </label>
                <label className="coa-check">
                  <input
                    type="checkbox"
                    checked={settings.allowCodeChangeAfterUse}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        allowCodeChangeAfterUse: event.target.checked,
                      })
                    }
                  />{" "}
                  اجازه تغییر کد پس از استفاده
                </label>
                <Button
                  type="submit"
                  disabled={
                    busy || !can(chartOfAccountsPermissions.manageSettings)
                  }
                >
                  ذخیره تنظیمات
                </Button>
              </form>
            </Panel>
          ) : null}
        </aside>
      </div>
      {pendingDelete && (
        <ConfirmationDialog
          title="حذف حساب"
          description={`حساب «${pendingDelete.name}» با کد ${pendingDelete.code} حذف شود؟`}
          confirmLabel="حذف حساب"
          busyLabel="در حال حذف…"
          busy={busy}
          error={deleteError}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void removeAccount(pendingDelete)}
        />
      )}
    </Page>
  );
}
