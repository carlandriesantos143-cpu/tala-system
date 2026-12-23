import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  AccessibleModal,
  handleDialogCancelEvent,
  isPointOutsideRect,
  syncDialogOpenState,
  type DialogLike,
  type FocusableLike,
} from "@/app/components/ui/AccessibleModal";

describe("AccessibleModal behavior and ARIA contract", () => {
  it("dismisses on Escape cancel event when preventClose is false", () => {
    const preventDefault = vi.fn();
    const onClose = vi.fn();

    const closed = handleDialogCancelEvent(
      { preventDefault },
      { preventClose: false, onClose },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);
  });

  it("blocks Escape dismissal while preventClose is true (e.g., save in progress)", () => {
    const preventDefault = vi.fn();
    const onClose = vi.fn();

    const closed = handleDialogCancelEvent(
      { preventDefault },
      { preventClose: true, onClose },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(closed).toBe(false);
  });

  it("detects backdrop clicks accurately against the dialog bounding rect", () => {
    const rect = { left: 100, right: 500, top: 80, bottom: 420 };

    expect(isPointOutsideRect(50, 200, rect)).toBe(true);
    expect(isPointOutsideRect(520, 200, rect)).toBe(true);
    expect(isPointOutsideRect(250, 20, rect)).toBe(true);
    expect(isPointOutsideRect(250, 480, rect)).toBe(true);

    expect(isPointOutsideRect(100, 80, rect)).toBe(false);
    expect(isPointOutsideRect(300, 250, rect)).toBe(false);
    expect(isPointOutsideRect(500, 420, rect)).toBe(false);
  });

  it("opens via showModal(), remembers trigger focus, and returns focus on close", () => {
    const triggerFocus = vi.fn();
    const trigger: FocusableLike = { focus: triggerFocus };
    const previousFocusRef: { current: FocusableLike | null } = {
      current: null,
    };

    const dialog: DialogLike = {
      open: false,
      showModal: vi.fn(() => {
        dialog.open = true;
      }),
      close: vi.fn(() => {
        dialog.open = false;
      }),
    };

    syncDialogOpenState(dialog, true, previousFocusRef, () => trigger);
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
    expect(previousFocusRef.current).toBe(trigger);

    syncDialogOpenState(dialog, false, previousFocusRef, () => null);
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
    expect(triggerFocus).toHaveBeenCalledTimes(1);
    expect(previousFocusRef.current).toBeNull();
  });

  it("renders native <dialog> wired with aria-labelledby and optional aria-describedby", () => {
    const htmlWithDescription = renderToStaticMarkup(
      createElement(
        AccessibleModal,
        {
          open: true,
          onClose: () => {},
          title: "Confirm Staff Update",
          description: "This updates database RLS permissions immediately.",
          titleId: "staff-confirm-title",
          descriptionId: "staff-confirm-desc",
        },
        createElement("p", null, "Modal body content"),
      ),
    );

    expect(htmlWithDescription).toContain("<dialog");
    expect(htmlWithDescription).toContain('aria-labelledby="staff-confirm-title"');
    expect(htmlWithDescription).toContain('id="staff-confirm-title"');
    expect(htmlWithDescription).toContain('aria-describedby="staff-confirm-desc"');
    expect(htmlWithDescription).toContain('id="staff-confirm-desc"');
    expect(htmlWithDescription).toContain('aria-label="Close dialog"');

    const htmlWithoutDescription = renderToStaticMarkup(
      createElement(AccessibleModal, {
        open: true,
        onClose: () => {},
        title: "Add Article",
        titleId: "article-title-heading",
      }),
    );

    expect(htmlWithoutDescription).toContain(
      'aria-labelledby="article-title-heading"',
    );
    expect(htmlWithoutDescription).not.toContain("aria-describedby=");
  });
});
