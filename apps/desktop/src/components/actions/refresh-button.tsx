import type { ButtonHTMLAttributes } from "react";

import "./refresh-button.css";

type RefreshButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  busy?: boolean;
  label?: string;
};

export function RefreshButton({
  busy = false,
  label = "تازه‌سازی",
  className = "",
  disabled,
  ...props
}: RefreshButtonProps) {
  const accessibleLabel = busy ? "در حال تازه‌سازی" : label;

  return (
    <button
      {...props}
      type={props.type ?? "button"}
      className={`ui-refresh-button${busy ? " is-loading" : ""}${className ? ` ${className}` : ""}`}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      disabled={disabled || busy}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4" />
        <path d="M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
      </svg>
    </button>
  );
}
