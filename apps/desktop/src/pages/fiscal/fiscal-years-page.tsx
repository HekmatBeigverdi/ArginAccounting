import { useEffect, useState } from "react";

import type { FiscalPeriod, FiscalYear } from "@argin/fiscal";
import { SqliteFiscalPeriodRepository, SqliteFiscalYearRepository } from "@argin/fiscal-tauri";
import { getDesktopDatabase } from "@argin/database-tauri";

import { useActiveContext } from "../../app/providers/active-context-provider";
import { Badge } from "../../components/data-display";
import { ConfirmationDialog } from "../../components/confirmation-dialog";
import { Feedback } from "../../components/feedback";
import { Button } from "../../components/forms";
import { Card, Page, Panel } from "../../components/layout";
import { deleteFiscalYearIfUnused } from "../../composition/fiscal/delete-fiscal-year-if-unused";
import { FiscalYearForm } from "../../features/fiscal/fiscal-year-form";

import "./fiscal-workspace.css";

const fiscalDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
});

function formatFiscalDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? value : fiscalDateFormatter.format(date);
}

const yearStatusLabels = {
  draft: "پیش‌نویس",
  open: "باز",
  closing: "در حال بستن",
  closed: "بسته"
} as const;

const periodStatusLabels = {
  open: "باز",
  locked: "قفل‌شده",
  closed: "بسته"
} as const;

function yearTone(status: keyof typeof yearStatusLabels) {
  if (status === "open") return "success" as const;
  if (status === "closing") return "warning" as const;
  if (status === "draft") return "info" as const;
  return "neutral" as const;
}

function periodTone(status: keyof typeof periodStatusLabels) {
  if (status === "open") return "success" as const;
  if (status === "locked") return "warning" as const;
  return "neutral" as const;
}

export function FiscalYearsPage() {
  const context = useActiveContext();
  const [periods, setPeriods] = useState<readonly FiscalPeriod[]>([]);
  const [periodError, setPeriodError] = useState("");
  const [isLoadingPeriods, setIsLoadingPeriods] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FiscalYear | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentTarget, setCurrentTarget] = useState<FiscalYear | null>(null);
  const [currentError, setCurrentError] = useState("");
  const [isSettingCurrent, setIsSettingCurrent] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!context.fiscalYearId) {
      setPeriods([]);
      setPeriodError("");
      return;
    }

    setIsLoadingPeriods(true);
    setPeriodError("");
    void getDesktopDatabase()
      .then((database) =>
        new SqliteFiscalPeriodRepository(database).findByFiscalYearId(context.fiscalYearId)
      )
      .then((records) => {
        if (!cancelled) setPeriods(records);
      })
      .catch(() => {
        if (!cancelled) setPeriodError("دریافت دوره‌های سال مالی با خطا مواجه شد.");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPeriods(false);
      });

    return () => { cancelled = true; };
  }, [context.fiscalYearId]);

  async function handleCreated(fiscalYearId: string): Promise<void> {
    await context.refresh();
    context.setFiscalYearId(fiscalYearId);
    setShowCreate(false);
  }

  async function handleDeleteFiscalYear(): Promise<void> {
    if (!deleteTarget) return;
    setDeleteError("");
    setIsDeleting(true);
    try {
      const database = await getDesktopDatabase();
      const result = await deleteFiscalYearIfUnused(database, deleteTarget.id);
      if (result === "has-invoices") {
        setDeleteError("این سال مالی صورتحساب فروش یا خرید دارد و قابل حذف نیست.");
        return;
      }
      if (result === "has-documents") {
        setDeleteError("این سال مالی سند یا تنظیمات وابسته دارد و قابل حذف نیست.");
        return;
      }
      if (result === "not-found") {
        setDeleteError("سال مالی موردنظر پیدا نشد. فهرست را تازه‌سازی کنید.");
        return;
      }
      setDeleteTarget(null);
      await context.refresh();
    } catch {
      setDeleteError("حذف سال مالی با خطا مواجه شد.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleSetCurrentFiscalYear(): Promise<void> {
    if (!currentTarget || !context.activeCompany) return;
    setCurrentError("");
    setIsSettingCurrent(true);
    try {
      const database = await getDesktopDatabase();
      await database.transaction(async (session) => {
        const repository = new SqliteFiscalYearRepository(session);
        const year = await repository.findById(currentTarget.id);
        if (!year || year.companyId !== context.activeCompany?.id) {
          throw new Error("fiscal_year_not_found");
        }
        await repository.setCurrent(year.companyId, year.id);
      });
      await context.refresh();
      context.setFiscalYearId(currentTarget.id);
      setCurrentTarget(null);
    } catch {
      setCurrentError("تغییر سال مالی جاری با خطا مواجه شد.");
    } finally {
      setIsSettingCurrent(false);
    }
  }

  if (context.isLoading) {
    return <Page className="fiscal-workspace"><Panel>در حال دریافت اطلاعات سال‌های مالی...</Panel></Page>;
  }

  return (
    <Page className="fiscal-workspace">
      <header className="fiscal-workspace__header">
        <div>
          <p className="fiscal-workspace__eyebrow">مدیریت مالی</p>
          <p>سال مالی شرکت فعال را انتخاب کنید، وضعیت و دوره‌های آن را ببینید یا سال مالی جدید تعریف کنید.</p>
        </div>
        <Button
          type="button"
          variant={showCreate ? "default" : "primary"}
          onClick={() => setShowCreate((value) => !value)}
          disabled={!context.activeCompany}
        >
          {showCreate ? "بازگشت به سال مالی" : "سال مالی جدید"}
        </Button>
      </header>

      {context.error ? <Feedback tone="error">{context.error}</Feedback> : null}

      {!context.activeCompany ? (
        <Feedback tone="info">برای مدیریت سال‌های مالی ابتدا یک شرکت تعریف یا از نوار بالای برنامه انتخاب کنید.</Feedback>
      ) : null}

      {context.activeCompany && showCreate ? (
        <Panel className="fiscal-workspace__create-panel">
          <FiscalYearForm companyId={context.activeCompany.id} onCreated={handleCreated} />
        </Panel>
      ) : null}

      {context.activeCompany && !showCreate ? (
        <div className="fiscal-workspace__layout">
          <aside className="fiscal-workspace__years" aria-label="سال‌های مالی">
            <div className="fiscal-workspace__section-heading">
              <div>
                <h3>سال‌های مالی {context.activeCompany.legalName}</h3>
                <p>{context.fiscalYears.length} سال مالی ثبت‌شده</p>
              </div>
            </div>

            {context.fiscalYears.length === 0 ? (
              <Panel className="fiscal-workspace__empty">
                <strong>هنوز سال مالی ثبت نشده است.</strong>
                <p>برای شروع عملیات مالی، اولین سال مالی این شرکت را تعریف کنید.</p>
                <Button type="button" variant="primary" onClick={() => setShowCreate(true)}>تعریف سال مالی</Button>
              </Panel>
            ) : (
              <div className="fiscal-workspace__year-list">
                {context.fiscalYears.map((year) => (
                  <button
                    key={year.id}
                    type="button"
                    className={`fiscal-workspace__year ${year.id === context.fiscalYearId ? "fiscal-workspace__year--active" : ""}`}
                    onClick={() => context.setFiscalYearId(year.id)}
                  >
                    <span>
                      <strong>{year.title}</strong>
                      <small dir="ltr">{year.code}</small>
                    </span>
                    <span className="fiscal-workspace__year-badges">
                      {year.isCurrent ? <Badge tone="info">جاری</Badge> : null}
                      <Badge tone={yearTone(year.status)}>{yearStatusLabels[year.status]}</Badge>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <main className="fiscal-workspace__details">
            {context.activeFiscalYear ? (
              <>
                <Card className="fiscal-workspace__summary">
                  <div className="fiscal-workspace__summary-title">
                    <div>
                      <p>سال مالی انتخاب‌شده</p>
                      <h3>{context.activeFiscalYear.title}</h3>
                    </div>
                    <div className="fiscal-workspace__year-badges">
                      {context.activeFiscalYear.isCurrent ? <Badge tone="info">سال جاری</Badge> : null}
                      <Badge tone={yearTone(context.activeFiscalYear.status)}>
                        {yearStatusLabels[context.activeFiscalYear.status]}
                      </Badge>
                      {!context.activeFiscalYear.isCurrent ? (
                        <Button
                          type="button"
                          compact
                          variant="primary"
                          onClick={() => {
                            setCurrentError("");
                            setCurrentTarget(context.activeFiscalYear);
                          }}
                        >
                          جاری‌کردن سال مالی
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        compact
                        variant="danger"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(context.activeFiscalYear);
                        }}
                      >
                        حذف سال مالی
                      </Button>
                    </div>
                  </div>
                  <dl className="fiscal-workspace__facts">
                    <div><dt>کد</dt><dd dir="ltr">{context.activeFiscalYear.code}</dd></div>
                    <div><dt>شروع</dt><dd>{formatFiscalDate(context.activeFiscalYear.startDate)}</dd></div>
                    <div><dt>پایان</dt><dd>{formatFiscalDate(context.activeFiscalYear.endDate)}</dd></div>
                    <div><dt>تعداد دوره‌ها</dt><dd>{periods.length}</dd></div>
                  </dl>
                </Card>

                <Panel className="fiscal-workspace__periods">
                  <div className="fiscal-workspace__section-heading">
                    <div>
                      <h3>دوره‌های مالی</h3>
                      <p>وضعیت دوره‌های ثبت‌شده برای سال مالی انتخاب‌شده.</p>
                    </div>
                  </div>

                  {periodError ? <Feedback tone="error">{periodError}</Feedback> : null}
                  {isLoadingPeriods ? <p className="fiscal-workspace__muted">در حال دریافت دوره‌ها...</p> : null}
                  {!isLoadingPeriods && !periodError && periods.length === 0 ? (
                    <Feedback tone="info">برای این سال مالی دوره‌ای ثبت نشده است.</Feedback>
                  ) : null}
                  {periods.length > 0 ? (
                    <div className="fiscal-workspace__period-list">
                      {periods.map((period) => (
                        <div key={period.id} className="fiscal-workspace__period">
                          <div>
                            <strong>{period.title}</strong>
                            <span dir="ltr">{period.code}</span>
                          </div>
                          <div className="fiscal-workspace__period-range">
                            {formatFiscalDate(period.startDate)} تا {formatFiscalDate(period.endDate)}
                          </div>
                          <Badge tone={periodTone(period.status)}>{periodStatusLabels[period.status]}</Badge>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </Panel>
              </>
            ) : context.fiscalYears.length > 0 ? (
              <Feedback tone="info">یک سال مالی را برای مشاهده جزئیات انتخاب کنید.</Feedback>
            ) : null}
          </main>
        </div>
      ) : null}
      {deleteTarget ? (
        <ConfirmationDialog
          eyebrow="حذف سال مالی"
          title={`حذف ${deleteTarget.title}؟`}
          description="سال مالی و دوره‌های آن فقط در صورتی حذف می‌شوند که صورتحساب یا سند وابسته‌ای نداشته باشند. این عملیات برگشت‌پذیر نیست."
          error={deleteError}
          confirmLabel="حذف سال مالی"
          busyLabel="در حال بررسی و حذف..."
          busy={isDeleting}
          onConfirm={() => void handleDeleteFiscalYear()}
          onCancel={() => {
            if (!isDeleting) {
              setDeleteTarget(null);
              setDeleteError("");
            }
          }}
        />
      ) : null}
      {currentTarget ? (
        <ConfirmationDialog
          eyebrow="تغییر سال مالی جاری"
          title={`سال مالی ${currentTarget.title} جاری شود؟`}
          description="پس از تأیید، این سال مالی به‌عنوان سال جاری شرکت انتخاب می‌شود و وضعیت جاری از سال فعلی برداشته خواهد شد."
          icon="calendar-check"
          tone="info"
          error={currentError}
          confirmLabel="تأیید و جاری‌کردن"
          busyLabel="در حال تغییر..."
          busy={isSettingCurrent}
          onConfirm={() => void handleSetCurrentFiscalYear()}
          onCancel={() => {
            if (!isSettingCurrent) {
              setCurrentTarget(null);
              setCurrentError("");
            }
          }}
        />
      ) : null}
    </Page>
  );
}
