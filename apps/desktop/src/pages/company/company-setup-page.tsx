import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import {
  addCompanyBranch,
  companyActivityTypeLabels,
  companyProfilePermissions,
  updateCompanyActivityType,
  CompanyValidationError,
  type CompanyActivityType,
} from "@argin/company";
import { SqliteBranchRepository, SqliteCompanyRepository, SqliteCompanyUnitOfWork } from "@argin/company-tauri";
import { getDesktopDatabase } from "@argin/database-tauri";

import { useAuthSession } from "../../app/providers/auth-session-provider";
import { useActiveContext } from "../../app/providers/active-context-provider";
import { Badge } from "../../components/data-display";
import { Feedback } from "../../components/feedback";
import { IconActionButton } from "../../components/actions/icon-action-button";
import { Button, Field, Input, Select } from "../../components/forms";
import { Page, Panel } from "../../components/layout";
import { CompanySetupForm } from "../../features/company/company-setup-form";
import { ConfirmationDialog } from "../../components/confirmation-dialog";

import "./company-workspace.css";
import "../../components/forms/basic-info-dialog.css";

const branchDateTimeFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23", timeZone: "Asia/Tehran",
});

function formatBranchDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : branchDateTimeFormatter.format(date);
}

export function CompanySetupPage() {
  const { session } = useAuthSession();
  const permissions = new Set(session?.user.permissions ?? []);
  const hasPermission = (permission: string) =>
    permissions.has("system.full-access") || permissions.has(permission);
  const canUpdateActivity = hasPermission(companyProfilePermissions.updateActivityType);
  const navigate = useNavigate();
  const context = useActiveContext();
  const [showCreate, setShowCreate] = useState(context.companies.length === 0);
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingCompany, setEditingCompany] = useState(false);
  const [codingModalOpen, setCodingModalOpen] = useState(false);
  const [detailCompanyId, setDetailCompanyId] = useState<string | null>(null);
  const [detailBranchId, setDetailBranchId] = useState<string | null>(null);
  const [deleteBranchTarget, setDeleteBranchTarget] = useState<(typeof context.branches)[number] | null>(null);
  const [deleteCompanyTarget, setDeleteCompanyTarget] = useState<(typeof context.companies)[number] | null>(null);
  const [companySearch, setCompanySearch] = useState("");
  const [companyStatusFilter, setCompanyStatusFilter] = useState("all");
  const [editLegalName, setEditLegalName] = useState("");
  const [editTradeName, setEditTradeName] = useState("");
  const [editNationalId, setEditNationalId] = useState("");
  const [editRegistrationNumber, setEditRegistrationNumber] = useState("");
  const [editStatus, setEditStatus] = useState<"active" | "inactive">("active");
  const [editBranchCode, setEditBranchCode] = useState("");
  const [editBranchName, setEditBranchName] = useState("");
  const [editBranchStatus, setEditBranchStatus] = useState<"active" | "inactive">("active");
  const [editBranchHeadOffice, setEditBranchHeadOffice] = useState(false);
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [activityType, setActivityType] = useState<CompanyActivityType>(
    context.activeCompany?.activityType ?? "custom"
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingBranch, setIsSavingBranch] = useState(false);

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

  async function saveCompany(company: NonNullable<typeof activeCompany>): Promise<void> {
    setIsSaving(true); setError(""); setMessage("");
    try {
      const database = await getDesktopDatabase();
      await new SqliteCompanyUnitOfWork(database).run(async (repositories) => {
        const current = await repositories.companies.findById(company.id);
        if (!current) throw new Error("شرکت موردنظر پیدا نشد.");
        await repositories.companies.update({
          ...current,
          legalName: editLegalName.trim(),
          tradeName: editTradeName.trim() || null,
          nationalId: editNationalId.trim() || null,
          registrationNumber: editRegistrationNumber.trim() || null,
          status: detailCompanyId === company.id ? editStatus : current.status,
          updatedAt: new Date().toISOString(),
        });
        if (activityType !== company.activityType) {
          // Reuse the open transaction so a denied activity change rolls back the full edit.
          await updateCompanyActivityType(
            { run: (operation) => operation(repositories) },
            { hasPermission: (permission) => Promise.resolve(hasPermission(permission)) },
            { companyId: company.id, activityType },
          );
        }
      });
      await context.refresh(); context.setCompanyId(company.id); setEditingCompany(false); setDetailCompanyId(null); setMessage("اطلاعات شرکت به‌روزرسانی شد.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ذخیره اطلاعات شرکت انجام نشد."); }
    finally { setIsSaving(false); }
  }

  async function saveBranch(branch: (typeof context.branches)[number]): Promise<void> {
    setIsSaving(true); setError(""); setMessage("");
    try {
      const database = await getDesktopDatabase();
      await new SqliteBranchRepository(database).update({ ...branch, code: editBranchCode.trim(), name: editBranchName.trim(), status: editBranchStatus, isHeadOffice: editBranchHeadOffice, updatedAt: new Date().toISOString() });
      await context.refresh();
      setDetailBranchId(null);
      setMessage("اطلاعات شعبه به‌روزرسانی شد.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ذخیره اطلاعات شعبه انجام نشد."); }
    finally { setIsSaving(false); }
  }

  async function deleteBranch(branch: (typeof context.branches)[number]): Promise<void> {
    setIsSaving(true); setError(""); setMessage("");
    try {
      const database = await getDesktopDatabase();
      await new SqliteBranchRepository(database).deleteIfUnused(branch.id);
      await context.refresh(); setDetailBranchId(null); setDeleteBranchTarget(null); setMessage("شعبه حذف شد.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "حذف شعبه انجام نشد."); }
    finally { setIsSaving(false); }
  }

  async function deleteCompany(company: NonNullable<typeof activeCompany>): Promise<void> {
    setIsSaving(true); setError(""); setMessage("");
    try {
      const database = await getDesktopDatabase();
      await new SqliteCompanyRepository(database).deleteIfUnused(company.id);
      await context.refresh(); setDeleteCompanyTarget(null); setDetailCompanyId(null); setEditingCompany(false); setMessage("شرکت حذف شد.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "حذف شرکت انجام نشد."); }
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
        <div><p>شرکت را انتخاب کنید تا شعب آن در ادامه نمایش داده شوند.</p></div>
        <Button type="button" variant="primary" onClick={() => setShowCreate((current) => !current)}>{showCreate ? "بازگشت به فهرست" : "تعریف شرکت جدید"}</Button>
      </header>
      {context.error ? <Feedback tone="error">{context.error}</Feedback> : null}
      {error && !deleteBranchTarget && !deleteCompanyTarget ? <Feedback tone="error">{error}</Feedback> : null}
      {message ? <Feedback tone="success">{message}</Feedback> : null}
      {showCreate ? <div className="company-workspace__modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}><section className="company-workspace__modal company-workspace__company-modal company-workspace__create-modal basic-info-dialog" role="dialog" aria-modal="true" aria-labelledby="company-create-title"><header><div><p>اطلاعات پایه</p><h3 id="company-create-title">تعریف شرکت و دفتر مرکزی</h3></div><button type="button" aria-label="بستن" onClick={() => setShowCreate(false)}>×</button></header><div className="company-workspace__detail-scroll"><p className="company-workspace__create-description">ثبت اولیه شرکت، دفتر مرکزی و اطلاعات اختیاری مالیاتی.</p><CompanySetupForm onCreated={async (result) => { await context.refresh(); context.setCompanyId(result.companyId); setShowCreate(false); setMessage("شرکت جدید ایجاد شد و به‌عنوان شرکت فعال انتخاب شد."); }} /></div></section></div> : <>
        <Panel className="company-workspace__table-panel">
          <div className="company-workspace__panel-title"><h3>فهرست شرکت‌ها</h3><p>{context.companies.length} شرکت ثبت‌شده</p></div>
          <div className="company-workspace__toolbar" aria-label="فیلتر شرکت‌ها"><label>جستجو<input value={companySearch} onChange={(e) => setCompanySearch(e.target.value)} placeholder="کد یا نام شرکت" /></label><label>وضعیت<select value={companyStatusFilter} onChange={(e) => setCompanyStatusFilter(e.target.value)}><option value="all">همه</option><option value="active">فعال</option><option value="inactive">غیرفعال</option></select></label></div>
          {context.companies.length ? <div className="company-workspace__table-wrap"><table className="company-workspace__table"><thead><tr><th>کد</th><th>نام شرکت</th><th>نام تجاری</th><th>شناسه ملی</th><th>نوع فعالیت</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{context.companies.filter((company) => { const query = companySearch.trim().toLocaleLowerCase(); return (!query || `${company.code} ${company.legalName} ${company.tradeName ?? ""}`.toLocaleLowerCase().includes(query)) && (companyStatusFilter === "all" || company.status === companyStatusFilter); }).map((company) => <tr key={company.id} className={company.id === context.companyId ? "is-selected" : ""} onClick={() => selectCompany(company.id, company.activityType)}>
            {company.id === context.companyId && editingCompany ? <><td dir="ltr">{company.code}</td><td><Input aria-label="نام شرکت" value={editLegalName} onChange={(e) => setEditLegalName(e.target.value)} /></td><td><Input aria-label="نام تجاری" value={editTradeName} onChange={(e) => setEditTradeName(e.target.value)} /></td><td><Input aria-label="شناسه ملی" value={editNationalId} onChange={(e) => setEditNationalId(e.target.value)} /></td><td><Select disabled={!canUpdateActivity} value={activityType} onChange={(e) => setActivityType(e.target.value as CompanyActivityType)}>{Object.entries(companyActivityTypeLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</Select></td><td>{company.status === "active" ? "فعال" : "غیرفعال"}</td><td><Button compact variant="primary" disabled={isSaving || !editLegalName.trim()} onClick={(e) => { e.stopPropagation(); void saveCompany(company); }}>ذخیره</Button> <Button compact onClick={(e) => { e.stopPropagation(); setEditingCompany(false); }}>انصراف</Button></td></> : <><td dir="ltr">{company.code}</td><td><strong>{company.legalName}</strong></td><td>{company.tradeName || "—"}</td><td dir="ltr">{company.nationalId || "—"}</td><td>{companyActivityTypeLabels[company.activityType]}</td><td><Badge tone={company.status === "active" ? "success" : "neutral"}>{company.status === "active" ? "فعال" : "غیرفعال"}</Badge></td><td><div className="ui-row-actions"><IconActionButton icon="view" label="مشاهده و ویرایش جزئیات شرکت" onClick={(e) => { e.stopPropagation(); selectCompany(company.id, company.activityType); setEditLegalName(company.legalName); setEditTradeName(company.tradeName ?? ""); setEditNationalId(company.nationalId ?? ""); setEditRegistrationNumber(company.registrationNumber ?? ""); setEditStatus(company.status); setActivityType(company.activityType); setDetailCompanyId(company.id); }} />{company.id === context.companyId ? <IconActionButton icon="edit" label="ویرایش ردیفی اطلاعات مهم شرکت" onClick={(e) => { e.stopPropagation(); setEditLegalName(company.legalName); setEditTradeName(company.tradeName ?? ""); setEditNationalId(company.nationalId ?? ""); setEditRegistrationNumber(company.registrationNumber ?? ""); setActivityType(company.activityType); setEditingCompany(true); }} /> : null}<IconActionButton icon="delete" label={`حذف شرکت ${company.legalName}`} disabled={isSaving} onClick={(e) => { e.stopPropagation(); setError(""); setDeleteCompanyTarget(company); }} /></div></td></>}
          </tr>)}</tbody></table></div> : <Feedback tone="info">هنوز شرکتی ثبت نشده است.</Feedback>}
        </Panel>
        {activeCompany && <Panel className="company-workspace__branch-panel"><div className="company-workspace__branch-header"><div><h3>شعب {activeCompany.legalName}</h3><p>{context.branches.length} شعبه · شرکت انتخاب‌شده</p></div><div className="company-workspace__branch-actions"><Button compact onClick={() => setCodingModalOpen(true)}>تغییر الگوی کدینگ</Button><Button compact variant="primary" onClick={() => setShowBranchForm((current) => !current)}>{showBranchForm ? "انصراف" : "+ افزودن شعبه"}</Button></div></div>
          {showBranchForm && <div className="company-workspace__branch-create"><div className="company-workspace__branch-create-grid basic-info-form-grid"><Field label="کد شعبه"><Input value={branchCode} maxLength={32} onChange={(e) => setBranchCode(e.target.value)} /></Field><Field label="نام شعبه"><Input value={branchName} maxLength={120} onChange={(e) => setBranchName(e.target.value)} /></Field></div><div className="company-workspace__branch-create-actions"><Button variant="primary" disabled={isSavingBranch || !branchCode.trim() || !branchName.trim()} onClick={() => void createBranch()}>{isSavingBranch ? "در حال ثبت..." : "ثبت شعبه"}</Button></div></div>}
          {context.branches.length ? <div className="company-workspace__table-wrap"><table className="company-workspace__table"><thead><tr><th>کد شعبه</th><th>نام شعبه</th><th>نوع</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{context.branches.map((branch) => <tr key={branch.id}><td dir="ltr">{branch.code}</td><td>{branch.name}</td><td>{branch.isHeadOffice ? <Badge tone="info">دفتر مرکزی</Badge> : <Badge>شعبه</Badge>}</td><td><Badge tone={branch.status === "active" ? "success" : "neutral"}>{branch.status === "active" ? "فعال" : "غیرفعال"}</Badge></td><td><div className="ui-row-actions"><IconActionButton icon="view" label={`مشاهده و ویرایش شعبه ${branch.name}`} onClick={() => { setEditBranchCode(branch.code); setEditBranchName(branch.name); setEditBranchStatus(branch.status); setEditBranchHeadOffice(branch.isHeadOffice); setDetailBranchId(branch.id); }} /><IconActionButton icon="delete" label={`حذف شعبه ${branch.name}`} disabled={isSaving} onClick={() => { setError(""); setDeleteBranchTarget(branch); }} /></div></td></tr>)}</tbody></table></div> : <Feedback tone="info">برای این شرکت شعبه‌ای ثبت نشده است.</Feedback>}
        </Panel>}
      </>}
      {detailCompanyId && (() => {
        const company = context.companies.find((item) => item.id === detailCompanyId);
        if (!company) return null;
        const companyBranches = context.branches.filter((item) => item.companyId === company.id);
        return <div className="company-workspace__modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetailCompanyId(null); }}><section className="company-workspace__modal company-workspace__company-modal basic-info-dialog" role="dialog" aria-modal="true" aria-labelledby="company-detail-title"><header><div><p>اطلاعات پایه</p><h3 id="company-detail-title">مشاهده / ویرایش شرکت</h3></div><button type="button" aria-label="بستن" onClick={() => setDetailCompanyId(null)}>×</button></header>
          <div className="company-workspace__detail-scroll">{error ? <Feedback tone="error">{error}</Feedback> : null}<fieldset className="company-workspace__detail-section"><legend>هویت و طبقه‌بندی</legend><div className="company-workspace__detail-grid basic-info-form-grid"><Field label="کد شرکت"><Input value={company.code} readOnly /></Field><Field label="نام قانونی شرکت"><Input value={editLegalName} onChange={(e) => setEditLegalName(e.target.value)} /></Field><Field label="نام تجاری"><Input value={editTradeName} onChange={(e) => setEditTradeName(e.target.value)} /></Field><Field label="شناسه ملی"><Input value={editNationalId} onChange={(e) => setEditNationalId(e.target.value)} /></Field><Field label="شماره ثبت"><Input value={editRegistrationNumber} onChange={(e) => setEditRegistrationNumber(e.target.value)} /></Field><Field label="نوع فعالیت"><Select disabled={!canUpdateActivity} value={activityType} onChange={(e) => setActivityType(e.target.value as CompanyActivityType)}>{Object.entries(companyActivityTypeLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</Select></Field><label className="company-workspace__status-switch"><span>وضعیت شرکت</span><input type="checkbox" role="switch" checked={editStatus === "active"} onChange={(e) => setEditStatus(e.target.checked ? "active" : "inactive")} /><strong>{editStatus === "active" ? "فعال" : "غیرفعال"}</strong></label></div></fieldset>
          <fieldset className="company-workspace__detail-section"><legend>تنظیمات شرکت</legend><div className="company-workspace__detail-grid basic-info-form-grid"><Field label="واحد پول پایه"><Input value={company.baseCurrency} readOnly /></Field><Field label="زبان و تقویم"><Input value={`${company.locale} · ${company.calendar}`} readOnly /></Field></div></fieldset>
          <fieldset className="company-workspace__detail-section"><legend>شعب شرکت</legend>{companyBranches.length ? <ul className="company-workspace__detail-branches">{companyBranches.map((branch) => <li key={branch.id}><strong>{branch.name}</strong><span dir="ltr">{branch.code}</span><span>{branch.isHeadOffice ? "دفتر مرکزی" : "شعبه"} · {branch.status === "active" ? "فعال" : "غیرفعال"}</span></li>)}</ul> : <p>شعبه‌ای ثبت نشده است.</p>}</fieldset></div>
          <footer className="company-workspace__modal-actions"><Button compact onClick={() => setDetailCompanyId(null)}>انصراف</Button><Button compact variant="primary" disabled={isSaving || !editLegalName.trim()} onClick={() => void saveCompany(company)}>{isSaving ? "در حال ذخیره..." : "ذخیره"}</Button></footer>
        </section></div>;
      })()}
      {detailBranchId && (() => {
        const branch = context.branches.find((item) => item.id === detailBranchId);
        if (!branch) return null;
        const company = context.companies.find((item) => item.id === branch.companyId);
        return <div className="company-workspace__modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetailBranchId(null); }}><section className="company-workspace__modal company-workspace__company-modal basic-info-dialog" role="dialog" aria-modal="true" aria-labelledby="branch-detail-title"><header><div><p>{company?.legalName ?? "شرکت"}</p><h3 id="branch-detail-title">مشاهده / ویرایش شعبه</h3></div><button type="button" aria-label="بستن" onClick={() => setDetailBranchId(null)}>×</button></header><div className="company-workspace__detail-scroll">{error ? <Feedback tone="error">{error}</Feedback> : null}<fieldset className="company-workspace__detail-section"><legend>مشخصات شعبه</legend><div className="company-workspace__detail-grid basic-info-form-grid"><Field label="کد شعبه"><Input value={editBranchCode} onChange={(e) => setEditBranchCode(e.target.value)} /></Field><Field label="نام شعبه"><Input value={editBranchName} onChange={(e) => setEditBranchName(e.target.value)} /></Field><Field label="شرکت"><Input value={company?.legalName ?? "—"} readOnly /></Field><label className="company-workspace__status-switch"><span>دفتر مرکزی</span><input type="checkbox" role="switch" checked={editBranchHeadOffice} onChange={(e) => setEditBranchHeadOffice(e.target.checked)} /><strong>{editBranchHeadOffice ? "بله" : "خیر"}</strong></label><label className="company-workspace__status-switch"><span>وضعیت شعبه</span><input type="checkbox" role="switch" checked={editBranchStatus === "active"} onChange={(e) => setEditBranchStatus(e.target.checked ? "active" : "inactive")} /><strong>{editBranchStatus === "active" ? "فعال" : "غیرفعال"}</strong></label><Field label="تاریخ ایجاد"><Input value={formatBranchDateTime(branch.createdAt)} readOnly /></Field><Field label="آخرین به‌روزرسانی"><Input value={formatBranchDateTime(branch.updatedAt)} readOnly /></Field></div></fieldset></div><footer className="company-workspace__modal-actions"><Button compact onClick={() => setDetailBranchId(null)}>انصراف</Button><Button compact variant="primary" disabled={isSaving || !editBranchCode.trim() || !editBranchName.trim()} onClick={() => void saveBranch(branch)}>{isSaving ? "در حال ذخیره..." : "ذخیره"}</Button></footer></section></div>;
      })()}
      {deleteBranchTarget && <ConfirmationDialog
        eyebrow="تأیید حذف"
        title="حذف این شعبه؟"
        description={<>شعبهٔ «<strong>{deleteBranchTarget.name}</strong>» حذف می‌شود. در صورت داشتن وابستگی، سیستم اجازهٔ حذف نخواهد داد.</>}
        error={error || undefined}
        confirmLabel="بله، حذف شود"
        busyLabel="در حال حذف…"
        busy={isSaving}
        onCancel={() => { setError(""); setDeleteBranchTarget(null); }}
        onConfirm={() => void deleteBranch(deleteBranchTarget)}
      />}
      {deleteCompanyTarget && <ConfirmationDialog
        eyebrow="تأیید حذف"
        title="حذف این شرکت؟"
        description={<>شرکت «<strong>{deleteCompanyTarget.legalName}</strong>» حذف می‌شود. در صورت داشتن سابقه یا وابستگی، سیستم اجازهٔ حذف نخواهد داد.</>}
        error={error || undefined}
        confirmLabel="بله، حذف شود"
        busyLabel="در حال حذف…"
        busy={isSaving}
        onCancel={() => { setError(""); setDeleteCompanyTarget(null); }}
        onConfirm={() => void deleteCompany(deleteCompanyTarget)}
      />}
      {codingModalOpen && <div className="company-workspace__modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setCodingModalOpen(false); }}><section className="company-workspace__modal" role="dialog" aria-modal="true" aria-labelledby="company-coding-title"><header><h3 id="company-coding-title">تغییر الگوی کدینگ</h3><button type="button" aria-label="بستن" onClick={() => setCodingModalOpen(false)}>×</button></header><p>برای شرکت «{activeCompany?.legalName}» الگوی کدینگ را پیش‌نمایش و سپس تأیید کنید.</p><div className="company-workspace__modal-actions"><Button onClick={() => setCodingModalOpen(false)}>بعداً</Button><Button variant="primary" onClick={() => navigate("/accounting/coding-templates")}>انتخاب و پیش‌نمایش الگو</Button></div></section></div>}
    </Page>
  );
}
