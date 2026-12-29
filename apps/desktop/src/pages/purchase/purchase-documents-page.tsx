import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  PurchaseApplicationError,
  purchasePermissions,
  type PurchaseDocumentSnapshot,
  type PurchaseDocumentStatus,
  type PurchaseDocumentType,
} from "@argin/purchase";
import { getDesktopDatabase } from "@argin/database-tauri";
import type { PartySelectorDto } from "@argin/party";
import type { ProductDto, ProductSelectorItemDto } from "@argin/product";
import type { WarehouseListItemDto } from "@argin/warehouse";
import { useActiveContext } from "../../app/providers/active-context-provider";
import { useAuthSession } from "../../app/providers/auth-session-provider";
import { useAuditServices } from "../../composition/audit";
import {
  createPurchaseWorkspaceServices,
  type PurchaseWorkspaceDetail,
  type PurchaseWorkspaceServices,
} from "../../composition/purchase/create-purchase-workspace-services";
import { Feedback } from "../../components/feedback";
import { RefreshButton } from "../../components/actions/refresh-button";
import { Page } from "../../components/layout";
import { emptyLine, latinDigits, purchaseLineDrafts, purchaseLineInput, type LineDraft } from "./purchase-draft-form";
import { PurchasePostingPanel } from "./purchase-posting-panel";
import { createPurchasePostingWorkspaceServices, type PurchasePostingWorkspaceServices } from "../../composition/purchase-posting/create-purchase-posting-workspace-services";
import "./purchase-documents-page.css";
import "./purchase-posting-panel.css";

const TYPE_LABELS: Record<PurchaseDocumentType, string> = {
  "purchase-order": "سفارش خرید",
  "supplier-invoice": "فاکتور تأمین‌کننده",
  "purchase-return": "برگشت از خرید",
  "purchase-correction": "اصلاح خرید",
};
const STATUS_LABELS: Record<PurchaseDocumentStatus, string> = {
  draft: "پیش‌نویس",
  submitted: "ارسال‌شده",
  approved: "تأییدشده",
  confirmed: "قطعی",
  cancelled: "لغوشده",
  returned: "برگشت‌شده",
  corrected: "اصلاح‌شده",
};
const RECEIPT_STATUS_LABELS: Record<string, string> = {
  draft: "پیش‌نویس", submitted: "ارسال‌شده", approved: "تأییدشده",
  confirmed: "قطعی", cancelled: "لغوشده", reversed: "برگشت‌شده",
};
const faDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const faDateTime = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const money = new Intl.NumberFormat("fa-IR");

const div = (a: number, b: number) => Math.trunc(a / b);
const mod = (a: number, b: number) => a - Math.trunc(a / b) * b;
function jalCal(jy: number) {
  const breaks = [
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
    2192, 2262, 2324, 2394, 2456, 3178,
  ];
  let leapJ = -14,
    jp = breaks[0]!,
    jump = 0;
  if (jy < jp || jy >= breaks[breaks.length - 1]!)
    throw new Error("تاریخ شمسی خارج از محدوده مجاز است.");
  for (let i = 1; i < breaks.length; i += 1) {
    const jm = breaks[i]!;
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const gy = jy + 621,
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150,
    march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}
function g2d(gy: number, gm: number, gd: number) {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}
function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1,
    gm = mod(div(i, 153), 12) + 1,
    gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}
function j2d(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}
function d2j(jdn: number) {
  const g = d2g(jdn);
  let jy = g.gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(g.gy, 3, r.march);
  let k = jdn - jdn1f,
    jm: number,
    jd: number;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}
function gregorianToJalali(value: string) {
  const [gy, gm, gd] = value.split("-").map(Number);
  if (!gy || !gm || !gd) return "";
  const j = d2j(g2d(gy, gm, gd));
  return (
    j.jy +
    "/" +
    String(j.jm).padStart(2, "0") +
    "/" +
    String(j.jd).padStart(2, "0")
  );
}
function jalaliToGregorian(value: string) {
  const normalized = latinDigits(value).trim().replace(/-/g, "/");
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!m) throw new Error("تاریخ را به‌صورت ۱۴۰۵/۰۶/۲۷ وارد کنید.");
  const jy = Number(m[1]),
    jm = Number(m[2]),
    jd = Number(m[3]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > 31)
    throw new Error("تاریخ شمسی معتبر نیست.");
  const jdn = j2d(jy, jm, jd),
    round = d2j(jdn);
  if (round.jy !== jy || round.jm !== jm || round.jd !== jd)
    throw new Error("تاریخ شمسی معتبر نیست.");
  const g = d2g(jdn);
  return (
    g.gy +
    "-" +
    String(g.gm).padStart(2, "0") +
    "-" +
    String(g.gd).padStart(2, "0")
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof PurchaseApplicationError) {
    if (error.code === "PURCHASE_APP_VERSION_CONFLICT")
      return "این سند هم‌زمان تغییر کرده است. نسخه جدید بارگذاری شد؛ دوباره عملیات را بررسی کنید.";
    if (error.code === "PURCHASE_APP_UNAUTHORIZED")
      return "برای این عملیات مجوز کافی ندارید.";
    if (error.field === "status") return "فقط سند پیش‌نویس قابل ویرایش است؛ وضعیت سند را بازخوانی کنید.";
    if (error.field === "scope") return "شرکت، شعبه، سال مالی و نوع سند هنگام ویرایش قابل تغییر نیستند.";
    if (error.field === "approval") return "چرخه تأیید این سند کامل نشده است.";
    if (error.field === "fiscalYearId")
      return "سال مالی انتخاب‌شده برای شرکت فعال معتبر نیست؛ سال مالی را دوباره انتخاب کنید.";
    if (error.field === "businessDate")
      return "تاریخ فاکتور خارج از محدوده سال مالی فعال است؛ تاریخ فاکتور یا سال مالی فعال بالای برنامه را اصلاح کنید.";
    if (error.field === "fiscalPeriodId")
      return "برای تاریخ فاکتور در سال مالی فعال، دوره مالی تعریف نشده است؛ دوره‌های مالی را بررسی کنید.";
    if (error.field === "supplierId")
      return "تأمین‌کننده در شرکت فعال یافت نشد؛ تأمین‌کننده را دوباره انتخاب کنید.";
    if (error.field === "supplierRole")
      return "طرف حساب انتخاب‌شده نقش تأمین‌کننده ندارد؛ یک تأمین‌کننده انتخاب کنید.";
    if (error.field === "supplierStatus")
      return "تأمین‌کننده انتخاب‌شده غیرفعال است؛ یک تأمین‌کننده فعال انتخاب کنید.";
    return "عملیات خرید معتبر نیست؛ " + error.field;
  }
  if (error instanceof Error && error.message) {
    if (error.message.includes("purchase_posting.account_mapping_missing")) {
      return "تطبیق خرید انجام شده است، اما برای ایجاد سند حسابداری یکی از قواعد اتصال نقش‌های خرید به حساب‌ها تعریف نشده است. اگر شرکت از کدینگ پیش‌فرض آرگین استفاده کند، برنامه تلاش می‌کند قواعد پایه موجودی کالا و حساب‌های پرداختنی را خودکار ایجاد کند؛ سپس عملیات را دوباره اجرا کنید.";
    }
    if (error.message.includes("purchase_posting.account_not_postable")) {
      return "حسابی که برای ثبت خرید انتخاب شده غیرفعال است یا اجازه ثبت مستقیم ندارد. کدینگ حساب‌ها و قواعد ثبت خرید را بررسی کنید.";
    }
    if (error.message.includes("purchase_posting.posting_rule_ambiguous")) {
      return "برای یکی از نقش‌های ثبت خرید بیش از یک قاعده هم‌اولویت پیدا شد. قواعد ثبت خرید باید بدون ابهام باشند.";
    }
    if (error.message.includes("purchase_posting.dimension_required_missing")) {
      return "یکی از حساب‌های سند خرید به بُعد حسابداری اجباری نیاز دارد اما عضو متناظر پیدا نشد. برای حساب پرداختنی، آرگین اکنون باید بُعد «طرف حساب» را از تأمین‌کننده به‌صورت خودکار ایجاد/متصل کند؛ عملیات را دوباره اجرا کنید. اگر خطا باقی ماند، تنظیمات ابعاد اجباری حساب مربوطه را بررسی کنید.";
    }
    return error.message;
  }
  if (typeof error === "string" && error.trim()) return error;
  return "عملیات با خطا مواجه شد.";
}

export function PurchaseDocumentsPage() {
  const active = useActiveContext();
  const { session } = useAuthSession();
  const audit = useAuditServices();
  const [services, setServices] = useState<PurchaseWorkspaceServices | null>(
    null,
  );
  const [postingServices, setPostingServices] = useState<PurchasePostingWorkspaceServices | null>(null);
  const [documents, setDocuments] = useState<
    readonly PurchaseDocumentSnapshot[]
  >([]);
  const [detail, setDetail] = useState<PurchaseWorkspaceDetail | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<PurchaseDocumentSnapshot | null>(null);
  const [editingLine, setEditingLine] = useState<number | null>(null);
  const [reasonOpen, setReasonOpen] = useState<"cancel" | "reopen" | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [classificationCorrectionOpen, setClassificationCorrectionOpen] = useState(false);
  const [classificationCorrectionReason, setClassificationCorrectionReason] = useState("");
  const [linkCompensationOpen, setLinkCompensationOpen] = useState<
    "return" | "correct" | null
  >(null);
  const [relatedDocumentId, setRelatedDocumentId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({});
  const [receiptSubmissionId, setReceiptSubmissionId] = useState("");
  const [warehouses, setWarehouses] = useState<readonly WarehouseListItemDto[]>(
    [],
  );
  const [suppliers, setSuppliers] = useState<readonly PartySelectorDto[]>([]);
  const [items, setItems] = useState<readonly ProductSelectorItemDto[]>([]);
  const [product, setProduct] = useState<ProductDto | null>(null);
  const [lineDraft, setLineDraft] = useState<LineDraft>(emptyLine());
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [newDraft, setNewDraft] = useState({
    documentType: "supplier-invoice" as PurchaseDocumentType,
    supplierId: "",
    businessDate: "",
    description: "",
    originalDocumentId: "",
    correctionReason: "",
  });

  const selected = detail?.document ?? null;
  const can = services?.can ?? (() => false);

  useEffect(() => {
    let cancelled = false;
    void getDesktopDatabase()
      .then((database) => {
        if (cancelled || !session) return;
        setServices(
          createPurchaseWorkspaceServices({
            database,
            actor: {
              id: session.user.id,
              displayName: session.user.displayName,
              permissions: session.user.permissions,
              branchIds: session.user.branchIds,
            },
            audit,
          }),
        );
        setPostingServices(createPurchasePostingWorkspaceServices({
          database,
          actor: {
            permissions: session.user.permissions,
            branchIds: session.user.branchIds,
          },
        }));
      })
      .catch((e) => !cancelled && setError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [session, audit]);

  const reload = useCallback(async () => {
    if (!services || !active.companyId || !active.branchId) return;
    setLoading(true);
    setError("");
    try {
      setDocuments(
        await services.list(active.companyId, active.branchId, search),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [services, active.companyId, active.branchId, search]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openDocument = useCallback(
    async (documentId: string) => {
      if (!services || !active.companyId) return;
      setError("");
      try {
        setDetail(await services.get(active.companyId, documentId));
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [services, active.companyId],
  );

  const openNew = async () => {
    if (!services || !active.companyId) return;
    setError("");
    setEditingDocument(null);
    setEditingLine(null);
    setProduct(null);
    setLines([]);
    setLineDraft(emptyLine());
    setNewDraft((d) => ({
      ...d,
      businessDate: gregorianToJalali(new Date().toISOString().slice(0, 10)),
      originalDocumentId: "",
      correctionReason: "",
    }));
    const [s, p] = await Promise.all([
      services.selectSuppliers(active.companyId),
      services.selectItems(active.companyId),
    ]);
    setSuppliers(s);
    setItems(p);
    setNewOpen(true);
  };

  const openEdit = async () => {
    if (!services || !selected) return;
    setError("");
    try {
      const [fresh, suppliers, items] = await Promise.all([
        services.get(selected.companyId, selected.documentId),
        services.selectSuppliers(selected.companyId),
        services.selectItems(selected.companyId),
      ]);
      if (!fresh) throw new Error("سند خرید یافت نشد.");
      if (fresh.document.status !== "draft") {
        setDetail(fresh);
        throw new Error("فقط سند پیش‌نویس قابل ویرایش است.");
      }
      const drafts = purchaseLineDrafts(fresh);
      setDetail(fresh);
      setEditingDocument(fresh.document);
      setEditingLine(null);
      setProduct(null);
      setLineDraft(emptyLine());
      setLines(drafts);
      setSuppliers(suppliers);
      setItems(items);
      setNewDraft({
        documentType: fresh.document.documentType,
        supplierId: fresh.document.supplierId,
        businessDate: gregorianToJalali(fresh.document.businessDate),
        description: fresh.document.description ?? "",
        originalDocumentId: fresh.document.correctionReference?.documentId ?? "",
        correctionReason: fresh.document.correctionReference?.reason ?? "",
      });
      setNewOpen(true);
    } catch (error) { setError(errorMessage(error)); }
  };

  const editLine = async (index: number) => {
    if (!services || !lines[index]) return;
    setError("");
    try {
      const line = lines[index]!;
      const item = await services.getItem(editingDocument?.companyId ?? active.companyId, line.productId);
      if (!item) throw new Error("کالای این ردیف یافت نشد.");
      setProduct(item);
      setLineDraft({ ...line });
      setEditingLine(index);
    } catch (error) { setError(errorMessage(error)); }
  };

  const chooseProduct = async (productId: string) => {
    if (!services || !active.companyId) {
      return;
    }
    const selectedItem = items.find((x) => x.productId === productId);
    const value = productId
      ? await services.getItem(active.companyId, productId)
      : null;
    setProduct(value);
    const defaultUnit =
      value?.masterData.commercial.defaultPurchaseUnitId ??
      value?.units?.baseUnitId ??
      "";
    const u = value?.units?.units.find((x) => x.unitId === defaultUnit);
    setLineDraft((d) => ({
      ...d,
      productId,
      productTitle: selectedItem?.title ?? "",
      taxLabel: undefined,
      unitId: defaultUnit,
      unitTitle: u?.title ?? "",
    }));
  };

  const addLine = (event: FormEvent) => {
    event.preventDefault();
    if (
      !product ||
      !lineDraft.productId ||
      !lineDraft.quantity ||
      !lineDraft.unitId ||
      !lineDraft.unitPrice
    ) {
      return;
    }
    setLines((current) => editingLine === null
      ? [...current, lineDraft]
      : current.map((line, index) => index === editingLine ? lineDraft : line));
    setEditingLine(null);
    setLineDraft(emptyLine());
    setProduct(null);
  };

  const createDocument = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!services) {
      setError("سرویس خرید آماده نیست؛ دوباره تلاش کنید.");
      return;
    }
    if (!active.companyId || !active.branchId || !active.fiscalYearId) {
      setError("شرکت، شعبه و سال مالی فعال را انتخاب کنید.");
      return;
    }
    if (!lines.length) {
      setError("حداقل یک ردیف اضافه کنید.");
      return;
    }
    if (lineDraft.productId || editingLine !== null) {
      setError("ابتدا تغییرات ردیف را اعمال کنید یا از ویرایش ردیف انصراف دهید.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const prepared = lines.map(purchaseLineInput);
      const input = {
        companyId: active.companyId,
        branchId: active.branchId,
        fiscalYearId: active.fiscalYearId,
        supplierId: newDraft.supplierId,
        documentType: newDraft.documentType,
        businessDate: jalaliToGregorian(newDraft.businessDate),
        description: newDraft.description.trim() || null,
        correctionReference: [
          "purchase-return",
          "purchase-correction",
        ].includes(newDraft.documentType)
          ? {
              documentId: newDraft.originalDocumentId,
              reason: newDraft.correctionReason.trim(),
            }
          : null,
        lines: prepared,
      };
      const created = editingDocument
        ? await services.edit(editingDocument, input)
        : await services.create(input);
      setNewOpen(false);
      setMessage(editingDocument ? "تغییرات سند خرید ذخیره شد." : "پیش‌نویس سند خرید ایجاد شد.");
      await reload();
      await openDocument(created.documentId);
    } catch (e) {
      if (editingDocument && e instanceof PurchaseApplicationError && e.code === "PURCHASE_APP_VERSION_CONFLICT") {
        await openDocument(editingDocument.documentId);
        setError("این سند هم‌زمان تغییر کرده است. فرم را ببندید و ویرایش را دوباره از نسخه جدید باز کنید.");
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setSaving(false);
    }
  };

  const createInventoryTrackingReplacement = async (event: FormEvent) => {
    event.preventDefault();
    if (!services || !selected || saving || !classificationCorrectionReason.trim()) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const replacement = await services.createInventoryTrackingReplacement(
        selected,
        classificationCorrectionReason,
      );
      setClassificationCorrectionOpen(false);
      setClassificationCorrectionReason("");
      setMessage(
        "فاکتور قبلی به‌صورت کنترل‌شده اصلاح شد و فاکتور جایگزین با وضعیت جدید ردیابی موجودی ساخته شد. فاکتور جایگزین را بررسی و چرخه تأیید آن را ادامه دهید.",
      );
      await reload();
      await openDocument(replacement.documentId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const lifecycle = async (
    action: "submit" | "approve" | "confirm" | "cancel" | "reopen",
    actionReason?: string | null,
  ) => {
    if (!services || !selected || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      let confirmedDocument: PurchaseDocumentSnapshot | null = null;
      if (action === "submit") await services.submit(selected, actionReason);
      else if (action === "approve")
        await services.approve(selected, actionReason);
      else if (action === "confirm")
        confirmedDocument = await services.confirm(selected, actionReason);
      else if (action === "cancel")
        await services.cancel(selected, actionReason);
      else
        await services.reopen(
          selected,
          actionReason?.trim() || "بازگشایی برای اصلاح",
        );
      setReasonOpen(null);
      setReason("");
      let postingError = "";
      if (
        confirmedDocument?.documentType === "supplier-invoice" &&
        !confirmedDocument.lines.some(line => line.lineKind === "stock-product") &&
        postingServices?.canExecute
      ) {
        try {
          await postingServices.executeSupplierInvoice({
            companyId: confirmedDocument.companyId,
            branchId: confirmedDocument.scope.branchId,
            sourceId: confirmedDocument.documentId,
          });
        } catch (cause) {
          postingError = cause instanceof Error ? cause.message : "ایجاد خودکار ثبت حسابداری ناموفق بود.";
        }
      }
      setMessage(
        postingError
          ? "سند قطعی شد، اما ثبت حسابداری خودکار نیاز به بررسی دارد."
          : "وضعیت سند با موفقیت به‌روزرسانی شد.",
      );
      if (postingError) setError(postingError);
      await reload();
      await openDocument(selected.documentId);
    } catch (e) {
      setError(errorMessage(e));
      if (
        e instanceof PurchaseApplicationError &&
        e.code === "PURCHASE_APP_VERSION_CONFLICT"
      )
        await openDocument(selected.documentId);
    } finally {
      setSaving(false);
    }
  };

  const linkCompensation = async (event: FormEvent) => {
    event.preventDefault();
    if (!services || !selected || !linkCompensationOpen || !relatedDocumentId)
      return;
    const related = documents.find(
      (item) => item.documentId === relatedDocumentId,
    );
    if (!related) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (linkCompensationOpen === "return")
        await services.returnPurchase(
          selected,
          relatedDocumentId,
          related.correctionReference?.reason ?? "برگشت خرید",
        );
      else
        await services.correct(
          selected,
          relatedDocumentId,
          related.correctionReference?.reason ?? "اصلاح خرید",
        );
      setLinkCompensationOpen(null);
      setRelatedDocumentId("");
      setMessage(
        linkCompensationOpen === "return"
          ? "برگشت خرید به سند اصلی متصل شد."
          : "اصلاح خرید به سند اصلی متصل شد.",
      );
      await reload();
      await openDocument(selected.documentId);
    } catch (e) {
      setError(errorMessage(e));
      if (
        e instanceof PurchaseApplicationError &&
        e.code === "PURCHASE_APP_VERSION_CONFLICT"
      )
        await openDocument(selected.documentId);
    } finally {
      setSaving(false);
    }
  };

  const openReceipt = async () => {
    if (!services || !selected) return;
    setError("");
    try {
      const fresh = await services.get(selected.companyId, selected.documentId);
      if (!fresh) throw new Error("سند خرید یافت نشد.");
      setDetail(fresh);
      const remaining = fresh.receiptFulfillment.filter(line => line.remainingBaseQuantity !== "0");
      if (!remaining.length) {
        setMessage("تمام مقدار کالاهای انباری این فاکتور قبلاً به رسید انبار تخصیص یافته است.");
        return;
      }
      setWarehouses(
        await services.selectWarehouses(
          selected.companyId,
          selected.scope.branchId,
        ),
      );
      setWarehouseId("");
      setReceiptQuantities(Object.fromEntries(
        remaining.map(line => [line.purchaseLineId, line.remainingBaseQuantity]),
      ));
      setReceiptSubmissionId(crypto.randomUUID());
      setReceiptOpen(true);
    } catch (error) { setError(errorMessage(error)); }
  };
  const stageReceipt = async (event: FormEvent) => {
    event.preventDefault();
    if (!services || !selected || !warehouseId || !receiptSubmissionId || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await services.stageInventoryReceipt(
        selected,
        warehouseId,
        receiptQuantities,
        receiptSubmissionId,
      );
      setReceiptOpen(false);
      setReceiptSubmissionId("");
      await openDocument(selected.documentId);
      setMessage("رسید انبار این سند ثبت شده است؛ وضعیت: " +
        (RECEIPT_STATUS_LABELS[result.status] ?? result.status));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const matchConfirmedReceipts = async () => {
    if (!services || !selected || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await services.matchConfirmedReceipts(selected);
      let postingCreated = false;
      let postingWarning = "";
      if (result.status === "matched") {
        await services.resolveReceiptCost(selected);
        if (postingServices?.canExecute) {
          try {
            await postingServices.executeSupplierInvoice({
              companyId: selected.companyId,
              branchId: selected.scope.branchId,
              sourceId: selected.documentId,
            });
            postingCreated = true;
          } catch (postingError) {
            postingWarning = errorMessage(postingError);
          }
        }
      }
      await openDocument(selected.documentId);
      setMessage(
        result.status === "matched"
          ? postingCreated
            ? "تطبیق خرید کامل شد، مبنای هزینه ثبت شد و سند حسابداری خرید ایجاد شد."
            : "تطبیق خرید کامل شد و مبنای هزینه ثبت شد."
          : result.status === "variance"
            ? "تطبیق انجام شد اما اختلاف سفارش/فاکتور نیاز به بررسی دارد."
            : "رسیدهای قطعی موجود تطبیق شدند؛ هنوز بخشی از مقدار فاکتور دریافت نشده است.",
      );
      if (postingWarning) setError(postingWarning);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const resolveReceiptCost = async () => {
    if (!services || !selected || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await services.resolveReceiptCost(selected);
      await openDocument(selected.documentId);
      setMessage("رسید با فاکتور تطبیق داده شد و مبنای هزینه موجودی ثبت شد. محاسبه ارزش موجودی از مسیر ارزش‌گذاری انجام می‌شود.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const facts = useMemo(
    () =>
      new Map(
        (detail?.commercialFacts ?? []).map((x) => [x.purchaseLineId, x]),
      ),
    [detail],
  );
  return (
    <Page>
      <div className="purchase-workspace" dir="rtl">
        <header className="purchase-workspace__toolbar">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجو در شماره سند یا تأمین‌کننده"
          />
          <RefreshButton
            label="بازخوانی"
            onClick={() => void reload().then(() => selected && openDocument(selected.documentId))}
            busy={loading}
          />
          {can(purchasePermissions.create) && (
            <button className="primary" onClick={() => void openNew()}>
              سند خرید جدید
            </button>
          )}
        </header>
        {error && <Feedback tone="error">{error}</Feedback>}
        {message && <Feedback tone="success">{message}</Feedback>}
        {!active.companyId || !active.branchId || !active.fiscalYearId ? (
          <Feedback tone="warning">
            شرکت، شعبه و سال مالی فعال را انتخاب کنید.
          </Feedback>
        ) : (
          <div className="purchase-workspace__grid">
            <section className="purchase-list" aria-label="فهرست اسناد خرید">
              <div className="purchase-list__header">
                <span>تاریخ</span>
                <span>سند / تأمین‌کننده</span>
                <span>وضعیت</span>
              </div>
              {documents.map((doc) => (
                <button
                  key={doc.documentId}
                  className={
                    "purchase-list__row " +
                    (selected?.documentId === doc.documentId ? "is-active" : "")
                  }
                  onClick={() => void openDocument(doc.documentId)}
                >
                  <span dir="ltr">
                    {faDate.format(new Date(doc.businessDate + "T00:00:00Z"))}
                  </span>
                  <span>
                    <strong>{doc.documentNumber ?? "بدون شماره"}</strong>
                    <small>
                      {doc.supplierSnapshot.displayName} —{" "}
                      {TYPE_LABELS[doc.documentType]}
                    </small>
                  </span>
                  <span className={"status status--" + doc.status}>
                    {STATUS_LABELS[doc.status]}
                  </span>
                </button>
              ))}
              {!documents.length && !loading && (
                <div className="empty">سند خریدی یافت نشد.</div>
              )}
            </section>
            <section className="purchase-detail">
              {!detail ? (
                <div className="empty">یک سند را برای مشاهده انتخاب کنید.</div>
              ) : (
                <>
                  <header>
                    <div>
                      <h2>
                        {TYPE_LABELS[detail.document.documentType]}{" "}
                        {detail.document.documentNumber ?? ""}
                      </h2>
                      <div className="meta">
                        <span>
                          {detail.document.supplierSnapshot.displayName}
                        </span>
                        <span dir="ltr">
                          {gregorianToJalali(detail.document.businessDate)}
                        </span>
                        <span>نسخه {detail.document.version}</span>
                      </div>
                    </div>
                    <span
                      className={"status status--" + detail.document.status}
                    >
                      {STATUS_LABELS[detail.document.status]}
                    </span>
                  </header>
                  {detail.document.documentType === "supplier-invoice" &&
                    detail.document.status === "confirmed" &&
                    detail.inventoryTrackingDrift.some(item =>
                      !item.invoiceStockTracking && item.currentStockTracking
                    ) && (
                    <div className="purchase-classification-warning" role="alert">
                      <strong>طبقه‌بندی موجودی کالا بعد از قطعی‌شدن فاکتور تغییر کرده است.</strong>
                      <span>
                        این فاکتور با Snapshot قدیمی «بدون ردیابی موجودی» ثبت شده، اما کالا اکنون موجودی‌دار است.
                        برای حفظ تاریخچه، فاکتور قطعی قبلی ویرایش نمی‌شود؛ از مسیر اصلاح کنترل‌شده یک فاکتور جایگزین بسازید.
                      </span>
                      <button
                        type="button"
                        className="primary"
                        disabled={saving}
                        onClick={() => {
                          setClassificationCorrectionReason(
                            "کالا هنگام ثبت فاکتور اشتباهاً بدون ردیابی موجودی بوده و پس از قطعی‌شدن اصلاح شده است.",
                          );
                          setClassificationCorrectionOpen(true);
                        }}
                      >
                        اصلاح طبقه‌بندی و ساخت فاکتور جایگزین
                      </button>
                    </div>
                  )}
                  <div className="purchase-detail__actions">
                    {detail.inventoryReceipts.length > 0 && (
                      <span className="status" role="status">
                        {detail.inventoryReceipts.length} رسید مرتبط
                        {" — "}
                        {detail.receiptFulfillment.every(line => line.remainingBaseQuantity === "0")
                          ? "تخصیص کامل"
                          : "تحویل/تخصیص جزئی"}
                      </span>
                    )}
                    {selected?.documentType === "supplier-invoice" &&
                      selected.status === "confirmed" &&
                      detail.inventoryReceipts.some(receipt => receipt.status === "confirmed") &&
                      detail.matching &&
                      detail.matching.committedStatus !== "matched" &&
                      can(purchasePermissions.manageMatching) && (
                        <button disabled={saving} onClick={() => void matchConfirmedReceipts()}>
                          تطبیق رسیدهای قطعی
                        </button>
                      )}
                    {selected?.documentType === "supplier-invoice" &&
                      selected.status === "confirmed" &&
                      detail.matching?.committedStatus === "matched" &&
                      detail.inventoryReceipts.some(receipt => receipt.status === "confirmed") &&
                      detail.receiptCostResolution.status !== "complete" &&
                      can(purchasePermissions.resolveCost) && (
                        <button disabled={saving} onClick={() => void resolveReceiptCost()}>
                          ثبت مبنای هزینه دریافت‌های تطبیق‌شده
                        </button>
                      )}
                    {selected?.documentType === "supplier-invoice" &&
                      detail.receiptCostResolution.status === "complete" && (
                        <span className="status status--confirmed" role="status">
                          مبنای هزینه دریافت‌ها ثبت شده
                        </span>
                      )}
                    {selected?.status === "draft" && can(purchasePermissions.edit) && (
                      <button disabled={saving} onClick={() => void openEdit()}>ویرایش</button>
                    )}
                    {selected?.status === "draft" &&
                      can(purchasePermissions.submit) && (
                        <button onClick={() => void lifecycle("submit")}>
                          ارسال برای تأیید
                        </button>
                      )}
                    {selected?.status === "submitted" &&
                      can(purchasePermissions.approve) && (
                        <button onClick={() => void lifecycle("approve")}>
                          تأیید
                        </button>
                      )}
                    {selected?.status === "approved" &&
                      can(purchasePermissions.confirm) && (
                        <button
                          className="primary"
                          onClick={() => void lifecycle("confirm")}
                        >
                          قطعی
                        </button>
                      )}
                    {selected &&
                      ["draft", "submitted", "approved"].includes(
                        selected.status,
                      ) &&
                      can(purchasePermissions.cancel) && (
                        <button
                          className="danger"
                          onClick={() => {
                            setReason("");
                            setReasonOpen("cancel");
                          }}
                        >
                          لغو
                        </button>
                      )}
                    {selected?.status === "approved" &&
                      can(purchasePermissions.reopen) && (
                        <button
                          onClick={() => {
                            setReason("");
                            setReasonOpen("reopen");
                          }}
                        >
                          بازگشت به پیش‌نویس
                        </button>
                      )}
                    {selected?.status === "confirmed" &&
                      selected.documentType === "supplier-invoice" &&
                      detail.receiptFulfillment.some(line => line.remainingBaseQuantity !== "0") &&
                      can("purchases.receipts.stage") && (
                        <button onClick={() => void openReceipt()}>
                          {detail.inventoryReceipts.length === 0
                            ? "ایجاد رسید انبار از فاکتور"
                            : "ایجاد رسید برای باقیمانده"}
                        </button>
                      )}
                    {selected?.status === "confirmed" &&
                      selected.documentType === "supplier-invoice" &&
                      can(purchasePermissions.return) &&
                      documents.some(
                        (x) =>
                          x.documentType === "purchase-return" &&
                          x.status === "confirmed" &&
                          x.correctionReference?.documentId ===
                            selected.documentId,
                      ) && (
                        <button
                          onClick={() => {
                            setRelatedDocumentId("");
                            setLinkCompensationOpen("return");
                          }}
                        >
                          ثبت برگشت تأییدشده
                        </button>
                      )}
                    {selected?.status === "confirmed" &&
                      selected.documentType === "supplier-invoice" &&
                      can(purchasePermissions.correct) &&
                      documents.some(
                        (x) =>
                          x.documentType === "purchase-correction" &&
                          x.status === "confirmed" &&
                          x.correctionReference?.documentId ===
                            selected.documentId,
                      ) && (
                        <button
                          onClick={() => {
                            setRelatedDocumentId("");
                            setLinkCompensationOpen("correct");
                          }}
                        >
                          ثبت اصلاح تأییدشده
                        </button>
                      )}
                  </div>
                  <div className="purchase-summary">
                    <div>
                      <span>جمع قبل از مالیات</span>
                      <strong>
                        {money.format(detail.totals.taxBaseAmount)} ریال
                      </strong>
                    </div>
                    <div>
                      <span>مالیات</span>
                      <strong>
                        {money.format(detail.totals.taxAmount)} ریال
                      </strong>
                    </div>
                    <div>
                      <span>مبلغ نهایی</span>
                      <strong>
                        {money.format(detail.totals.grandTotal)} ریال
                      </strong>
                    </div>
                  </div>
                  {detail.document.documentType === "supplier-invoice" &&
                    detail.receiptFulfillment.length > 0 && (
                    <section className="purchase-receipt-progress" aria-label="وضعیت دریافت انبار">
                      <header>
                        <strong>وضعیت دریافت انبار</strong>
                        <span>
                          {detail.receiptFulfillment.every(line => line.remainingBaseQuantity === "0")
                            ? "تخصیص کامل"
                            : "در انتظار تکمیل دریافت"}
                        </span>
                      </header>
                      {detail.receiptFulfillment.map(line => (
                        <div className="purchase-receipt-progress__line" key={line.purchaseLineId}>
                          <span>{line.itemDisplayName}</span>
                          <span dir="ltr">فاکتور: {line.invoicedBaseQuantity}</span>
                          <span dir="ltr">تخصیص‌یافته: {line.allocatedBaseQuantity}</span>
                          <strong dir="ltr">باقیمانده: {line.remainingBaseQuantity} {line.baseUnitTitle}</strong>
                        </div>
                      ))}
                      {detail.inventoryReceipts.length > 0 && (
                        <small>
                          رسیدهای مرتبط: {detail.inventoryReceipts.map(receipt =>
                            (receipt.documentNumber ?? "بدون شماره") + " (" +
                            (RECEIPT_STATUS_LABELS[receipt.status] ?? receipt.status) + ")"
                          ).join("، ")}
                        </small>
                      )}
                    </section>
                  )}
                  <div className="purchase-lines-wrap">
                    <table className="purchase-lines">
                      <thead>
                        <tr>
                          <th>ردیف</th>
                          <th>کالا / خدمت</th>
                          <th>مقدار</th>
                          <th>قیمت واحد</th>
                          <th>تخفیف</th>
                          <th>هزینه اضافی</th>
                          <th>مالیات</th>
                          <th>مبلغ نهایی</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.document.lines.map((line) => {
                          const fact = facts.get(line.lineId);
                          const total = detail.lineTotals[line.lineId];
                          return (
                            <tr key={line.lineId}>
                              <td>{line.position}</td>
                              <td>
                                <strong>{line.itemSnapshot.displayName}</strong>
                                <small>{line.itemSnapshot.code}</small>
                                {line.itemType === "product" && (
                                  <span className={`purchase-item-inventory-badge ${line.itemSnapshot.stockTracking ? "is-stock" : "is-non-stock"}`}>
                                    {line.itemSnapshot.stockTracking
                                      ? "کالای موجودی‌دار"
                                      : "کالا — بدون ردیابی موجودی"}
                                  </span>
                                )}
                              </td>
                              <td dir="ltr">
                                {fact?.commercialTerms.quantity
                                  .enteredQuantity ?? "—"}{" "}
                                {fact?.commercialTerms.quantity.enteredUnit
                                  .title ?? ""}
                              </td>
                              <td dir="ltr">
                                {fact
                                  ? money.format(
                                      fact.commercialTerms.unitPrice.amount,
                                    )
                                  : "—"}
                              </td>
                              <td>
                                {total
                                  ? money.format(total.discountAmount)
                                  : "—"}
                              </td>
                              <td>
                                {total ? money.format(total.chargeAmount) : "—"}
                              </td>
                              <td>
                                {total ? money.format(total.taxAmount) : "—"}
                              </td>
                              <td>
                                <strong>
                                  {total ? money.format(total.grandTotal) : "—"}
                                </strong>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {detail.document.documentType === "supplier-invoice" && detail.matching && (
                    <section className="purchase-matching" aria-label="تطبیق خرید">
                      <header>
                        <div>
                          <strong>تطبیق خرید</strong>
                          <small>
                            {detail.matching.mode === "three-way"
                              ? "تطبیق سه‌طرفه: سفارش خرید + رسید انبار + فاکتور"
                              : "تطبیق دوطرفه: رسید انبار + فاکتور"}
                          </small>
                        </div>
                        <span className="status">
                          {detail.matching.committedStatus === "matched"
                            ? "تطبیق کامل"
                            : detail.matching.committedStatus === "partially-matched"
                              ? "تطبیق جزئی"
                              : detail.matching.committedStatus === "variance"
                                ? "دارای اختلاف"
                                : detail.matching.proposals.length > 0
                                  ? "آماده ثبت تطبیق"
                                  : "بدون تطبیق"}
                        </span>
                      </header>
                      {detail.matching.lines.map(line => {
                        const committed = detail.matching?.committedLines.find(
                          item => item.invoiceLineId === line.invoiceLineId,
                        );
                        return (
                        <div className="purchase-matching__line" key={line.invoiceLineId}>
                          <span>{detail.document.lines.find(item => item.lineId === line.invoiceLineId)?.itemSnapshot.displayName ?? line.productId}</span>
                          <span dir="ltr">فاکتور: {line.invoiceBaseQuantity}</span>
                          <span dir="ltr">تطبیق‌شده: {committed?.matchedBaseQuantity ?? "0"}</span>
                          <strong dir="ltr">باقیمانده: {committed?.remainingBaseQuantity ?? line.invoiceBaseQuantity}</strong>
                          {detail.matching?.mode === "three-way" && (
                            <span>
                              {line.orderQuantityVariance
                                ? "اختلاف مقدار سفارش"
                                : !line.priceWithinTolerance
                                  ? "اختلاف قیمت خارج از تلرانس"
                                  : "سفارش منطبق"}
                            </span>
                          )}
                        </div>
                        );
                      })}
                    </section>
                  )}
                  {!detail.inventoryTrackingDrift.some(item =>
                    !item.invoiceStockTracking && item.currentStockTracking
                  ) && (
                  <PurchasePostingPanel
                    services={postingServices}
                    companyId={detail.document.companyId}
                    branchId={detail.document.scope.branchId}
                    sourceType={detail.document.documentType}
                    sourceId={detail.document.documentId}
                    sourceStatus={detail.document.status}
                    stockLineCount={detail.document.lines.filter(line => line.lineKind === "stock-product").length}
                    receiptFulfilled={
                      detail.receiptFulfillment.length === 0 ||
                      detail.receiptFulfillment.every(line => line.remainingBaseQuantity === "0")
                    }
                    matchingStatus={detail.matching?.committedStatus ?? null}
                  />
                  )}
                  <details className="purchase-history">
                    <summary>تاریخچه گردش</summary>
                    <ol>
                      {detail.document.lifecycleHistory.map((item, index) => (
                        <li key={index}>
                          <span dir="ltr">
                            {faDateTime.format(new Date(item.occurredAt))}
                          </span>
                          <span>
                            {STATUS_LABELS[item.fromStatus]} ←{" "}
                            {STATUS_LABELS[item.toStatus]}
                          </span>
                          <span>{item.reason ?? "—"}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                </>
              )}
            </section>
          </div>
        )}

        {newOpen && (
          <div className="purchase-modal" role="presentation">
            <div
              className="purchase-modal__sheet"
              role="dialog"
              aria-modal="true"
              aria-label={editingDocument ? "ویرایش سند خرید" : "ایجاد سند خرید"}
            >
              <form className="purchase-new-header" onSubmit={createDocument}>
                <h2 className="wide">{editingDocument ? "ویرایش سند خرید " + (editingDocument.documentNumber ?? "") : "سند خرید جدید"}</h2>
                <p className="wide">
                  سال مالی فعال: {active.activeFiscalYear?.title ?? "انتخاب نشده"}
                  {active.activeFiscalYear && (
                    <> — از <bdi>{gregorianToJalali(active.activeFiscalYear.startDate)}</bdi>
                      {" تا "}<bdi>{gregorianToJalali(active.activeFiscalYear.endDate)}</bdi></>
                  )}
                </p>
                {error && (
                  <div className="wide" role="alert">
                    <Feedback tone="error">{error}</Feedback>
                  </div>
                )}
                <label>
                  نوع سند
                  <select
                    disabled={!!editingDocument}
                    value={newDraft.documentType}
                    onChange={(e) => {
                      const documentType = e.target
                        .value as PurchaseDocumentType;
                      setNewDraft((d) => ({
                        ...d,
                        documentType,
                        originalDocumentId: "",
                        correctionReason: "",
                      }));
                    }}
                  >
                    <option value="purchase-order">سفارش خرید</option>
                    <option value="supplier-invoice">فاکتور تأمین‌کننده</option>
                    <option value="purchase-return">برگشت از خرید</option>
                    <option value="purchase-correction">اصلاح خرید</option>
                  </select>
                </label>
                {["purchase-return", "purchase-correction"].includes(
                  newDraft.documentType,
                ) && (
                  <label>
                    سند اصلی
                    <select
                      required
                      value={newDraft.originalDocumentId}
                      onChange={(e) => {
                        const original = documents.find(
                          (x) => x.documentId === e.target.value,
                        );
                        setNewDraft((d) => ({
                          ...d,
                          originalDocumentId: e.target.value,
                          supplierId: original?.supplierId ?? "",
                        }));
                      }}
                    >
                      <option value="">انتخاب فاکتور قطعی…</option>
                      {documents
                        .filter(
                          (x) =>
                            x.documentType === "supplier-invoice" &&
                            x.status === "confirmed",
                        )
                        .map((x) => (
                          <option key={x.documentId} value={x.documentId}>
                            {x.documentNumber ?? x.documentId} —{" "}
                            {x.supplierSnapshot.displayName}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label>
                  تأمین‌کننده
                  <select
                    required
                    disabled={[
                      "purchase-return",
                      "purchase-correction",
                    ].includes(newDraft.documentType)}
                    value={newDraft.supplierId}
                    onChange={(e) =>
                      setNewDraft((d) => ({ ...d, supplierId: e.target.value }))
                    }
                  >
                    <option value="">انتخاب کنید…</option>
                    {suppliers.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.code} — {x.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  تاریخ شمسی
                  <input
                    required
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="1405/06/27"
                    value={newDraft.businessDate}
                    onChange={(e) =>
                      setNewDraft((d) => ({
                        ...d,
                        businessDate: e.target.value,
                      }))
                    }
                  />
                </label>
                {["purchase-return", "purchase-correction"].includes(
                  newDraft.documentType,
                ) && (
                  <label className="wide">
                    علت برگشت یا اصلاح
                    <textarea
                      required
                      value={newDraft.correctionReason}
                      onChange={(e) =>
                        setNewDraft((d) => ({
                          ...d,
                          correctionReason: e.target.value,
                        }))
                      }
                    />
                  </label>
                )}
                <label className="wide">
                  شرح
                  <input
                    value={newDraft.description}
                    onChange={(e) =>
                      setNewDraft((d) => ({
                        ...d,
                        description: e.target.value,
                      }))
                    }
                  />
                </label>
                <section className="purchase-new-lines wide">
                  <h3>ردیف‌های خرید</h3>
                  {lines.map((line, index) => (
                    <div className="purchase-draft-line" key={index}>
                      <span>{index + 1}</span>
                      <strong>{line.productTitle}</strong>
                      <span dir="ltr">
                        {line.quantity} {line.unitTitle}
                      </span>
                      <span>
                        {money.format(Number(line.unitPrice || 0))} ریال
                      </span>
                      <button type="button" disabled={saving || editingLine !== null || !!lineDraft.productId}
                        onClick={() => void editLine(index)}>ویرایش</button>
                      <button
                        type="button"
                        disabled={saving || editingLine !== null}
                        onClick={() =>
                          setLines((current) =>
                            current.filter((_, i) => i !== index),
                          )
                        }
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                  {!lines.length && (
                    <p className="empty">حداقل یک ردیف اضافه کنید.</p>
                  )}
                </section>
                <footer className="wide">
                  <button type="button" disabled={saving} onClick={() => setNewOpen(false)}>
                    انصراف
                  </button>
                  <button
                    className="primary"
                    disabled={
                      saving ||
                      !lines.length ||
                      !newDraft.supplierId ||
                      (["purchase-return", "purchase-correction"].includes(
                        newDraft.documentType,
                      ) &&
                        (!newDraft.originalDocumentId ||
                          !newDraft.correctionReason.trim()))
                    }
                  >
                    {saving ? "در حال ثبت…" : editingDocument ? "ذخیره تغییرات" : "ایجاد پیش‌نویس"}
                  </button>
                </footer>
              </form>
              <form className="purchase-line-form" onSubmit={addLine}>
                <h3>{editingLine === null ? "افزودن ردیف" : "ویرایش ردیف " + (editingLine + 1)}</h3>
                <label>
                  کالا / خدمت
                  <select
                    required
                    value={lineDraft.productId}
                    onChange={(e) => void chooseProduct(e.target.value)}
                  >
                    <option value="">انتخاب کنید…</option>
                    {items.map((x) => (
                      <option key={x.productId} value={x.productId}>
                        {x.code} — {x.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  مقدار
                  <input
                    required
                    dir="ltr"
                    inputMode="decimal"
                    value={lineDraft.quantity}
                    onChange={(e) =>
                      setLineDraft((d) => ({ ...d, quantity: e.target.value }))
                    }
                  />
                </label>
                <label>
                  واحد
                  <select
                    required
                    disabled={!product?.units}
                    value={lineDraft.unitId}
                    onChange={(e) => {
                      const u = product?.units?.units.find(
                        (x) => x.unitId === e.target.value,
                      );
                      setLineDraft((d) => ({
                        ...d,
                        unitId: e.target.value,
                        unitTitle: u?.title ?? "",
                      }));
                    }}
                  >
                    <option value="">انتخاب کنید…</option>
                    {product?.units?.units.map((u) => (
                      <option key={u.unitId} value={u.unitId}>
                        {u.title} ({u.code})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  قیمت واحد (ریال)
                  <input
                    required
                    dir="ltr"
                    inputMode="decimal"
                    value={lineDraft.unitPrice}
                    onChange={(e) =>
                      setLineDraft((d) => ({ ...d, unitPrice: e.target.value }))
                    }
                  />
                </label>
                <label>
                  تخفیف (درصد)
                  <input
                    dir="ltr"
                    inputMode="decimal"
                    value={lineDraft.discountPercent}
                    onChange={(e) =>
                      setLineDraft((d) => ({
                        ...d,
                        discountPercent: e.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  هزینه اضافی (ریال)
                  <input
                    dir="ltr"
                    inputMode="decimal"
                    value={lineDraft.chargeAmount}
                    onChange={(e) =>
                      setLineDraft((d) => ({
                        ...d,
                        chargeAmount: e.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  مالیات
                  <input
                    readOnly
                    value={
                      lineDraft.taxLabel ?? (product?.masterData.tax.treatment === "taxable"
                        ? (product.masterData.tax.vatRateBasisPoints ?? 0) /
                            100 +
                          "٪"
                        : "معاف / مشمول نیست")
                    }
                  />
                </label>
                <label className="wide">
                  شرح ردیف
                  <input
                    value={lineDraft.description}
                    onChange={(e) =>
                      setLineDraft((d) => ({
                        ...d,
                        description: e.target.value,
                      }))
                    }
                  />
                </label>
                <footer className="wide">
                  {(editingLine !== null || lineDraft.productId) && (
                    <button type="button" disabled={saving} onClick={() => {
                      setEditingLine(null);
                      setLineDraft(emptyLine());
                      setProduct(null);
                    }}>انصراف از ردیف</button>
                  )}
                  <button type="submit" disabled={!product || saving}>
                    {editingLine === null ? "افزودن ردیف" : "اعمال تغییرات ردیف"}
                  </button>
                </footer>
              </form>
            </div>
          </div>
        )}

        {reasonOpen && selected && (
          <div className="purchase-modal" role="presentation">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void lifecycle(reasonOpen, reason);
              }}
              role="dialog"
              aria-modal="true"
            >
              <h2>
                {reasonOpen === "cancel"
                  ? "لغو سند خرید"
                  : "بازگشت به پیش‌نویس"}
              </h2>
              <label>
                علت
                <textarea
                  required
                  autoFocus
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <footer>
                <button type="button" onClick={() => setReasonOpen(null)}>
                  انصراف
                </button>
                <button
                  className={reasonOpen === "cancel" ? "danger" : "primary"}
                  disabled={saving || !reason.trim()}
                >
                  تأیید
                </button>
              </footer>
            </form>
          </div>
        )}

        {linkCompensationOpen && selected && (
          <div className="purchase-modal" role="presentation">
            <form onSubmit={linkCompensation} role="dialog" aria-modal="true">
              <h2>
                {linkCompensationOpen === "return"
                  ? "اتصال برگشت خرید"
                  : "اتصال اصلاح خرید"}
              </h2>
              <p>
                فقط سند جبرانی قطعی که به همین فاکتور اصلی ارجاع دارد قابل
                انتخاب است.
              </p>
              <label>
                سند جبرانی
                <select
                  required
                  value={relatedDocumentId}
                  onChange={(e) => setRelatedDocumentId(e.target.value)}
                >
                  <option value="">انتخاب کنید…</option>
                  {documents
                    .filter(
                      (x) =>
                        x.documentType ===
                          (linkCompensationOpen === "return"
                            ? "purchase-return"
                            : "purchase-correction") &&
                        x.status === "confirmed" &&
                        x.correctionReference?.documentId ===
                          selected.documentId,
                    )
                    .map((x) => (
                      <option key={x.documentId} value={x.documentId}>
                        {x.documentNumber ?? x.documentId}
                      </option>
                    ))}
                </select>
              </label>
              <footer>
                <button
                  type="button"
                  onClick={() => setLinkCompensationOpen(null)}
                >
                  انصراف
                </button>
                <button
                  className="primary"
                  disabled={saving || !relatedDocumentId}
                >
                  ثبت ارتباط
                </button>
              </footer>
            </form>
          </div>
        )}

        {classificationCorrectionOpen && selected && detail && (
          <div className="purchase-modal" role="presentation">
            <form onSubmit={createInventoryTrackingReplacement} role="dialog" aria-modal="true">
              <h2>اصلاح طبقه‌بندی موجودی فاکتور قطعی</h2>
              <p>
                این عملیات فاکتور قطعی قبلی را ویرایش نمی‌کند. فاکتور قبلی با وضعیت «اصلاح‌شده»
                حفظ می‌شود و یک فاکتور تأمین‌کننده جایگزین با Snapshot فعلی کالا ساخته خواهد شد.
              </p>
              <div className="purchase-classification-diff">
                {detail.inventoryTrackingDrift.map(item => (
                  <div key={item.purchaseLineId}>
                    <strong>{item.itemDisplayName}</strong>
                    <span>
                      فاکتور قبلی: {item.invoiceStockTracking ? "موجودی‌دار" : "بدون ردیابی موجودی"}
                      {" ← "}
                      وضعیت فعلی کالا: {item.currentStockTracking ? "موجودی‌دار" : "بدون ردیابی موجودی"}
                    </span>
                  </div>
                ))}
              </div>
              <label>
                علت اصلاح
                <textarea
                  required
                  autoFocus
                  value={classificationCorrectionReason}
                  onChange={(event) => setClassificationCorrectionReason(event.target.value)}
                />
              </label>
              <small>
                این مسیر فقط زمانی مجاز است که برای فاکتور قبلی هنوز رسید انبار یا ثبت حسابداری ایجاد نشده باشد.
              </small>
              <footer>
                <button
                  type="button"
                  onClick={() => setClassificationCorrectionOpen(false)}
                >
                  انصراف
                </button>
                <button
                  className="primary"
                  disabled={saving || !classificationCorrectionReason.trim()}
                >
                  ساخت فاکتور جایگزین
                </button>
              </footer>
            </form>
          </div>
        )}

        {receiptOpen && selected && detail && (
          <div className="purchase-modal" role="presentation">
            <form onSubmit={stageReceipt} role="dialog" aria-modal="true">
              <h2>ایجاد رسید انبار از فاکتور</h2>
              <p>
                اطلاعات کالا از فاکتور منتقل شده است. فقط انبار و مقدار واقعی این دریافت را کنترل کنید؛
                می‌توانید دریافت جزئی ثبت کنید و برای باقیمانده بعداً رسید دیگری بسازید.
              </p>
              <label>
                انبار مقصد
                <select
                  required
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  <option value="">انتخاب کنید…</option>
                  {warehouses.map((x) => (
                    <option key={x.warehouseId} value={x.warehouseId}>
                      {x.code} — {x.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="purchase-receipt-lines">
                <div className="purchase-receipt-lines__header">
                  <span>کالا</span>
                  <span>فاکتور</span>
                  <span>قبلاً تخصیص‌یافته</span>
                  <span>باقیمانده</span>
                  <span>این دریافت</span>
                </div>
                {detail.receiptFulfillment
                  .filter(line => line.remainingBaseQuantity !== "0")
                  .map(line => (
                    <div className="purchase-receipt-lines__row" key={line.purchaseLineId}>
                      <strong>{line.itemDisplayName}</strong>
                      <span dir="ltr">{line.invoicedBaseQuantity} {line.baseUnitTitle}</span>
                      <span dir="ltr">{line.allocatedBaseQuantity}</span>
                      <span dir="ltr">{line.remainingBaseQuantity}</span>
                      <input
                        dir="ltr"
                        inputMode="decimal"
                        required
                        value={receiptQuantities[line.purchaseLineId] ?? ""}
                        onChange={(e) => setReceiptQuantities(current => ({
                          ...current,
                          [line.purchaseLineId]: latinDigits(e.target.value),
                        }))}
                        aria-label={"مقدار دریافت " + line.itemDisplayName}
                      />
                    </div>
                  ))}
              </div>
              <footer>
                <button type="button" onClick={() => setReceiptOpen(false)}>
                  انصراف
                </button>
                <button className="primary" disabled={saving || !warehouseId}>
                  ایجاد پیش‌نویس رسید انبار
                </button>
              </footer>
            </form>
          </div>
        )}
      </div>
    </Page>
  );
}
