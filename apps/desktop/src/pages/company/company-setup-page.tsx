import { useEffect, useMemo, useState } from "react";

import {
  addCompanyBranch,
  companyActivityTypeLabels,
  companyProfilePermissions,
  type CompanyActivityType,
  CompanyValidationError,
  updateCompanyActivityType
} from "@argin/company";
import { SqliteCompanyRepository, SqliteCompanyUnitOfWork } from "@argin/company-tauri";
import { getDesktopDatabase } from "@argin/database-tauri";

import { useActiveContext } from "../../app/providers/active-context-provider";
import { useAuthSession } from "../../app/providers/auth-session-provider";
import { Badge } from "../../components/data-display";
import { Feedback } from "../../components/feedback";
import { Button, Field, Input, Select } from "../../components/forms";
import { Page, Panel } from "../../components/layout";
import { CompanySetupForm } from "../../features/company/company-setup-form";

import "./company-workspace.css";

export function CompanySetupPage() {
  const context = useActiveContext();
  const { session } = useAuthSession();
  const [showCreate, setShowCreate] = useState(context.companies.length === 0);
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingCompany, setEditingCompany] = useState(false);
  const [codingModalOpen, setCodingModalOpen] = useState(false);
  const [editLegalName, setEditLegalName] = useState("");
  const [editTradeName, setEditTradeName] = useState("");
  const [editNationalId, setEditNationalId] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [activityType, setActivityType] = useState<CompanyActivityType>(
    context.activeCompany?.activityType ?? "custom"
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingBranch, setIsSavingBranch] = useState(false);

  const permissions = useMemo(
    () => new Set(session?.user.permissions ?? []),
    [session]
  );
  const hasFullAccess = permissions.has("system.full-access");
  const canUpdateActivity =
    hasFullAccess || permissions.has(companyProfilePermissions.updateActivityType);

  const activeCompany = context.activeCompany;

  useEffect(() => {
    if (activeCompany) setActivityType(activeCompany.activityType);
    setShowBranchForm(false);
    setBranchCode("");
    setBranchName("");
  }, [activeCompany]);

  useEffect(() => {
    if (context.companies.length === 0) setShowCreate(true);
  }, [context.companies.length]);

  function selectCompany(companyId: string, nextActivityType: CompanyActivityType): void {
    setMessage("");
    setError("");
    setActivityType(nextActivityType);
    context.setCompanyId(companyId);
    setShowCreate(false);
  }

  async function saveActivityType(): Promise<void> {
    if (!activeCompany || !canUpdateActivity) return;
    setIsSaving(true);
    setMessage("");
    setError("");

    try {
      const database = await getDesktopDatabase();
      const unitOfWork = new SqliteCompanyUnitOfWork(database);
      await updateCompanyActivityType(
        unitOfWork,
        {
          hasPermission(permission) {
            return Promise.resolve(hasFullAccess || permissions.has(permission));
          }
        },
        {
          companyId: activeCompany.id,
          activityType
        }
      );
      await context.refresh();
      context.setCompanyId(activeCompany.id);
      setMessage("نوع فعالیت شرکت با موفقیت به‌روزرسانی شد. پیشنهاد الگوی کدینگ فقط پس از پیش‌نمایش و تأیید قابل اعمال است.");
    } catch (reason) {
      if (reason instanceof CompanyValidationError) {
        setError(reason.issues.map((issue) => issue.message).join(" "));
      } else {
        setError(
          reason instanceof Error
            ? reason.message
            : "به‌روزرسانی اطلاعات شرکت انجام نشد."
        );
      }
    } finally {
      setIsSaving(false);
    }
  }


  async function saveCompany(company: NonNullable<typeof activeCompany>): Promise<void> {
    setIsSaving(true); setError(""); setMessage("");
    try {
      const database = await getDesktopDatabase();
      await new SqliteCompanyRepository(database).update({ ...company, legalName: editLegalName.trim(), tradeName: editTradeName.trim() || null, nationalId: editNationalId.trim() || null, activityType, updatedAt: new Date().toISOString() });
      await context.refresh(); context.setCompanyId(company.id); setEditingCompany(false); setMessage("اطلاعات شرکت به‌روزرسانی شد.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ذخیره اطلاعات شرکت انجام نشد."); }
    finally { setIsSaving(false); }
  }

  async function createBranch(): Promise<void> {
    if (!activeCompany) return;
    setIsSavingBranch(true);
    setMessage("");
    setError("");

    try {
      const database = await getDesktopDatabase();
      const unitOfWork = new SqliteCompanyUnitOfWork(database);
      const branch = await addCompanyBranch(unitOfWork, {
        companyId: activeCompany.id,
        code: branchCode,
        name: branchName
      });
      await context.refresh();
      context.setCompanyId(activeCompany.id);
      setBranchCode("");
      setBranchName("");
      setShowBranchForm(false);
      setMessage(`شعبه «${branch.name}» با موفقیت به شرکت اضافه شد.`);
    } catch (reason) {
      if (reason instanceof CompanyValidationError) {
        setError(reason.issues.map((issue) => issue.message).join(" "));
      } else {
        setError(
          reason instanceof Error
            ? reason.message
            : "ثبت شعبه جدید انجام نشد."
        );
      }
    } finally {
      setIsSavingBranch(false);
    }
  }

  return (
    <Page className="company-workspace">
      <header className="company-workspace__header">
        <div><h2>شرکت‌ها و شعب</h2><p>شرکت را انتخاب کنید تا شعب آن در ادامه نمایش داده شوند.</p></div>
        <Button type="button" variant="primary" onClick={() => setShowCreate((current) => !current)}>{showCreate ? "بازگشت به فهرست" : "تعریف شرکت جدید"}</Button>
      </header>
      {context.error ? <Feedback tone="error">{context.error}</Feedback> : null}
      {error ? <Feedback tone="error">{error}</Feedback> : null}
      {message ? <Feedback tone="success">{message}</Feedback> : null}
      {showCreate ? <Panel className="company-workspace__create-panel"><div className="company-workspace__panel-title"><h3>تعریف شرکت و دفتر مرکزی</h3><p>ثبت اولیه شرکت، دفتر مرکزی و اطلاعات اختیاری مالیاتی.</p></div><CompanySetupForm onCreated={async (result) => { await context.refresh(); context.setCompanyId(result.companyId); setShowCreate(false); setMessage("شرکت جدید ایجاد شد و به‌عنوان شرکت فعال انتخاب شد."); }} /></Panel> : <>
        <Panel className="company-workspace__table-panel">
          <div className="company-workspace__panel-title"><h3>فهرست شرکت‌ها</h3><p>{context.companies.length} شرکت ثبت‌شده</p></div>
          {context.companies.length ? <div className="company-workspace__table-wrap"><table className="company-workspace__table"><thead><tr><th>کد</th><th>نام شرکت</th><th>نام تجاری</th><th>شناسه ملی</th><th>نوع فعالیت</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{context.companies.map((company) => <tr key={company.id} className={company.id === context.companyId ? "is-selected" : ""} onClick={() => selectCompany(company.id, company.activityType)}>
            {company.id === context.companyId && editingCompany ? <><td dir="ltr">{company.code}</td><td><Input aria-label="نام شرکت" value={editLegalName} onChange={(e) => setEditLegalName(e.target.value)} /></td><td><Input aria-label="نام تجاری" value={editTradeName} onChange={(e) => setEditTradeName(e.target.value)} /></td><td><Input aria-label="شناسه ملی" value={editNationalId} onChange={(e) => setEditNationalId(e.target.value)} /></td><td><Select value={activityType} onChange={(e) => setActivityType(e.target.value as CompanyActivityType)}>{Object.entries(companyActivityTypeLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</Select></td><td>{company.status === "active" ? "فعال" : "غیرفعال"}</td><td><Button compact variant="primary" disabled={isSaving || !editLegalName.trim()} onClick={(e) => { e.stopPropagation(); void saveCompany(company); }}>ذخیره</Button> <Button compact onClick={(e) => { e.stopPropagation(); setEditingCompany(false); }}>انصراف</Button></td></> : <><td dir="ltr">{company.code}</td><td><strong>{company.legalName}</strong></td><td>{company.tradeName || "—"}</td><td dir="ltr">{company.nationalId || "—"}</td><td>{companyActivityTypeLabels[company.activityType]}</td><td><Badge tone={company.status === "active" ? "success" : "neutral"}>{company.status === "active" ? "فعال" : "غیرفعال"}</Badge></td><td>{company.id === context.companyId ? <Button compact onClick={(e) => { e.stopPropagation(); setEditLegalName(company.legalName); setEditTradeName(company.tradeName ?? ""); setEditNationalId(company.nationalId ?? ""); setActivityType(company.activityType); setEditingCompany(true); }}>ویرایش</Button> : ""}</td></>}
          </tr>)}</tbody></table></div> : <Feedback tone="info">هنوز شرکتی ثبت نشده است.</Feedback>}
        </Panel>
        {activeCompany && <Panel className="company-workspace__branch-panel"><div className="company-workspace__branch-header"><div><h3>شعب {activeCompany.legalName}</h3><p>{context.branches.length} شعبه · شرکت انتخاب‌شده</p></div><div className="company-workspace__branch-actions"><Button compact onClick={() => setCodingModalOpen(true)}>تغییر الگوی کدینگ</Button><Button compact variant="primary" onClick={() => setShowBranchForm((current) => !current)}>{showBranchForm ? "انصراف" : "+ افزودن شعبه"}</Button></div></div>
          {showBranchForm && <div className="company-workspace__branch-create"><div className="company-workspace__branch-create-grid"><Field label="کد شعبه"><Input value={branchCode} maxLength={32} onChange={(e) => setBranchCode(e.target.value)} /></Field><Field label="نام شعبه"><Input value={branchName} maxLength={120} onChange={(e) => setBranchName(e.target.value)} /></Field></div><div className="company-workspace__branch-create-actions"><Button variant="primary" disabled={isSavingBranch || !branchCode.trim() || !branchName.trim()} onClick={() => void createBranch()}>{isSavingBranch ? "در حال ثبت..." : "ثبت شعبه"}</Button></div></div>}
          {context.branches.length ? <div className="company-workspace__table-wrap"><table className="company-workspace__table"><thead><tr><th>کد شعبه</th><th>نام شعبه</th><th>نوع</th><th>وضعیت</th></tr></thead><tbody>{context.branches.map((branch) => <tr key={branch.id}><td dir="ltr">{branch.code}</td><td>{branch.name}</td><td>{branch.isHeadOffice ? <Badge tone="info">دفتر مرکزی</Badge> : <Badge>شعبه</Badge>}</td><td><Badge tone={branch.status === "active" ? "success" : "neutral"}>{branch.status === "active" ? "فعال" : "غیرفعال"}</Badge></td></tr>)}</tbody></table></div> : <Feedback tone="info">برای این شرکت شعبه‌ای ثبت نشده است.</Feedback>}
        </Panel>}
      </>}
      {codingModalOpen && <div className="company-workspace__modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setCodingModalOpen(false); }}><section className="company-workspace__modal" role="dialog" aria-modal="true" aria-labelledby="company-coding-title"><header><h3 id="company-coding-title">تغییر الگوی کدینگ</h3><button type="button" aria-label="بستن" onClick={() => setCodingModalOpen(false)}>×</button></header><p>برای شرکت «{activeCompany?.legalName}» الگوی کدینگ را پیش‌نمایش و سپس تأیید کنید.</p><div className="company-workspace__modal-actions"><Button onClick={() => setCodingModalOpen(false)}>بعداً</Button><Button variant="primary" onClick={() => { window.location.href = "/accounting/coding-templates"; }}>انتخاب و پیش‌نمایش الگو</Button></div></section></div>}
    </Page>
  );
}