# Confirmation Dialog Reference Pattern

This document is the design and usage reference for confirmation dialogs in the ArginAccounting desktop app. Use the shared `ConfirmationDialog` component for deletion and other irreversible actions. Do not create a separate dialog with a different appearance in a page.

## Reference implementation

- Component: `apps/desktop/src/components/confirmation-dialog.tsx`
- Styles: `apps/desktop/src/components/confirmation-dialog.css`
- Usage example: branch deletion in `apps/desktop/src/pages/company/company-setup-page.tsx`

```tsx
<ConfirmationDialog
  eyebrow="تأیید حذف"
  title="حذف این شعبه؟"
  description={<>شعبهٔ «<strong>{branch.name}</strong>» حذف می‌شود.</>}
  error={error || undefined}
  confirmLabel="بله، حذف شود"
  busyLabel="در حال حذف…"
  busy={isSaving}
  onCancel={closeConfirmation}
  onConfirm={confirmDeletion}
/>
```

## Visual rules

- Use a full-screen, dark translucent backdrop with a 3px background blur.
- Center the dialog. Its maximum width is 25rem; on narrow screens it must fit the available width.
- Use the application surface color, an approximately 1.15rem corner radius, and a soft shadow.
- Place a small delete icon above the text. Give it a very light red background and a subtle border.
- Content order: icon, short “confirm deletion” eyebrow, main title, concise description, related error (if any), divider, and actions.
- Emphasize the item’s name with `<strong>` and clearly state what the action will do.
- Center the neutral “Cancel” button and red “Confirm deletion” button side by side. Place Cancel first and Confirm second.
- Show operation errors inside the dialog, above the buttons. Do not repeat the same error behind the backdrop at the top of the page.
- Keep the entrance animation brief and subtle. Disable it for `prefers-reduced-motion`.

## Behavior and accessibility

- Keep `role="alertdialog"`, `aria-modal="true"`, and title/description associations through `aria-labelledby` and `aria-describedby`.
- Cancel and clicking outside the dialog must not execute the operation.
- While an operation is running, disable both buttons and change the confirmation button text to `busyLabel`.
- Keep save failures and dependency errors inside the dialog so the user can decide what to do next.
- Pass item-specific text and labels into the component as props. Keep the deletion logic in the page, not in the shared component.

For non-destructive actions, use this component only when its red confirmation treatment and delete icon are semantically appropriate. If a neutral or success confirmation is needed, extend this component with an explicit `tone` prop first; do not create a parallel visual variant.
