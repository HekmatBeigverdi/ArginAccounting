import type { ButtonHTMLAttributes, ReactNode } from "react";

type IconName = "edit" | "view" | "delete" | "refresh" | "archive" | "restore";

const icons: Record<IconName, ReactNode> = {
  edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></>,
  view: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  delete: <><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></>,
  refresh: <><path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.5-3"/></>,
  archive: <><path d="M3 4h18v4H3z"/><path d="M5 8v12h14V8M9 12h6"/></>,
  restore: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 8v5l3 2"/></>
};

export function IconActionButton({ icon, label, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; children?: ReactNode }) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      className={`ui-icon-action ${className}`.trim()}
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icons[icon]}</svg>
      {children}
    </button>
  );
}
