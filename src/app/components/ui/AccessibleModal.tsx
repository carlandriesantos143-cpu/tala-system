import {
  useEffect,
  useId,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";

export interface RectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Pure geometry check for pointer backdrop clicks on native `<dialog>`.
 * Tests coordinates against the dialog's bounding rect rather than
 * `event.target`, because padding and gaps inside `<dialog>` also report
 * the `<dialog>` element as `event.target`.
 */
export function isPointOutsideRect(
  clientX: number,
  clientY: number,
  rect: RectBounds,
): boolean {
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/**
 * Shared handler for native `<dialog>` `cancel` events (triggered by Escape
 * or mobile back gestures). Always prevents raw uncontrolled closing so React
 * state stays the single source of truth, and honors `preventClose` during
 * in-flight async mutations.
 */
export function handleDialogCancelEvent(
  event: Pick<Event, "preventDefault">,
  options: { preventClose: boolean; onClose: () => void },
): boolean {
  event.preventDefault();
  if (options.preventClose) {
    return false;
  }
  options.onClose();
  return true;
}

export interface DialogLike {
  open: boolean;
  showModal: () => void;
  close: () => void;
  focus?: () => void;
}

export interface FocusableLike {
  focus?: () => void;
}

/**
 * Synchronizes a `<dialog>` element with a controlled React `open` flag,
 * capturing the previously focused trigger on open and restoring focus to
 * that trigger on close.
 */
export function syncDialogOpenState(
  dialog: DialogLike | null,
  open: boolean,
  previousFocusRef: { current: FocusableLike | null },
  getActiveElement: () => FocusableLike | null = () =>
    typeof document !== "undefined"
      ? (document.activeElement as FocusableLike | null)
      : null,
): void {
  if (!dialog) return;

  if (open) {
    if (!dialog.open) {
      previousFocusRef.current = getActiveElement();
      dialog.showModal();
    }
  } else if (dialog.open) {
    dialog.close();
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    prev?.focus?.();
  }
}

export interface AccessibleModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  titleId?: string;
  descriptionId?: string;
  /** Blocks Escape, close button, and backdrop dismiss while saving. */
  preventClose?: boolean;
  /** Allows light-dismiss on backdrop click when `preventClose` is false. */
  closeOnBackdropClick?: boolean;
  /** Width utility class such as `max-w-md`, `max-w-lg`, `max-w-2xl`. */
  maxWidthClassName?: string;
  /** Optional leading icon or badge placed alongside the dialog title. */
  headerLeading?: ReactNode;
  /** Hide the top-right close button when footer actions suffice. */
  showCloseButton?: boolean;
  closeAriaLabel?: string;
  children?: ReactNode;
  footer?: ReactNode;
}

/**
 * Shared Calm Clinical modal backed by the native `<dialog>` element
 * (`showModal()`). Provides top-layer rendering, inert background, native
 * Escape handling, focus containment, and focus restoration without drop
 * shadows or heavy runtime dependencies.
 */
export function AccessibleModal({
  open,
  onClose,
  title,
  description,
  titleId,
  descriptionId,
  preventClose = false,
  closeOnBackdropClick = true,
  maxWidthClassName = "max-w-lg",
  headerLeading,
  showCloseButton = true,
  closeAriaLabel = "Close dialog",
  children,
  footer,
}: AccessibleModalProps) {
  const autoId = useId();
  const resolvedTitleId = titleId ?? `modal-title-${autoId}`;
  const resolvedDescId = description
    ? (descriptionId ?? `modal-desc-${autoId}`)
    : undefined;

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<FocusableLike | null>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    syncDialogOpenState(dialogRef.current, open, previousFocusRef);
  }, [open]);

  // Clean up if unmounted while open so focus returns to trigger
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) {
        dialog.close();
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        prev?.focus?.();
      }
    };
  }, []);

  // Intercept Escape / platform close requests
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onCancel = (event: Event) => {
      handleDialogCancelEvent(event, { preventClose, onClose });
    };

    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [preventClose, onClose]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (!closeOnBackdropClick || preventClose || !dialogRef.current) {
      pressedOutsideRef.current = false;
      return;
    }
    const rect = dialogRef.current.getBoundingClientRect();
    pressedOutsideRef.current = isPointOutsideRect(
      event.clientX,
      event.clientY,
      rect,
    );
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (!pressedOutsideRef.current || !dialogRef.current) return;
    pressedOutsideRef.current = false;
    if (!closeOnBackdropClick || preventClose) return;
    const rect = dialogRef.current.getBoundingClientRect();
    if (isPointOutsideRect(event.clientX, event.clientY, rect)) {
      onClose();
    }
  };

  if (!open) {
    return (
      <dialog
        ref={dialogRef}
        aria-labelledby={resolvedTitleId}
        aria-describedby={resolvedDescId}
        className={`tala-modal w-[calc(100%-2rem)] ${maxWidthClassName}`}
      />
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={resolvedTitleId}
      aria-describedby={resolvedDescId}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className={`tala-modal w-[calc(100%-2rem)] ${maxWidthClassName}`}
    >
      <div className="flex flex-col max-h-[min(90dvh,calc(100dvh-2rem))] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[#E2E8F0] shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            {headerLeading}
            <div className="min-w-0">
              <h2
                id={resolvedTitleId}
                className="text-base font-semibold text-[#0F172A] leading-snug"
              >
                {title}
              </h2>
              {description && (
                <p
                  id={resolvedDescId}
                  className="text-xs text-[#475569] mt-1 leading-relaxed"
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              disabled={preventClose}
              onClick={onClose}
              aria-label={closeAriaLabel}
              className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        {children && (
          <div className="px-6 py-5 overflow-y-auto flex-1 min-h-0">
            {children}
          </div>
        )}

        {/* Footer Actions */}
        {footer && (
          <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC]/50 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
