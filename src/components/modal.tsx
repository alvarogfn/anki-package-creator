import { type ReactNode } from "react";

import {
  FloatingFocusManager,
  FloatingOverlay,
  FloatingPortal,
  useDismiss,
  useFloating,
  useId,
  useInteractions,
  useRole,
} from "@floating-ui/react";

interface ModalProps {
  children: ReactNode;
  description?: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  size?: "sm" | "md" | "lg";
  title: string;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  lg: "max-w-3xl",
  md: "max-w-xl",
  sm: "max-w-md",
};

export function Modal({
  children,
  description,
  onOpenChange,
  open,
  size = "md",
  title,
}: ModalProps) {
  const { context, refs } = useFloating({
    onOpenChange,
    open,
  });

  const dismiss = useDismiss(context, { outsidePressEvent: "mousedown" });
  const role = useRole(context, { role: "dialog" });
  const { getFloatingProps } = useInteractions([dismiss, role]);

  const titleId = useId();
  const descriptionId = useId();

  if (!open) {
    return null;
  }

  return (
    <FloatingPortal>
      <FloatingOverlay
        className="z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[2px]"
        lockScroll
      >
        <FloatingFocusManager context={context}>
          <div
            aria-describedby={description ? descriptionId : undefined}
            aria-labelledby={titleId}
            ref={refs.setFloating}
            {...getFloatingProps()}
            className={`flex max-h-[85vh] w-full ${SIZE_CLASSES[size]} flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl`}
          >
            <header className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-4">
              <div className="flex flex-col gap-0.5">
                <h2
                  className="m-0 text-lg font-semibold tracking-tight text-stone-900"
                  id={titleId}
                >
                  {title}
                </h2>
                {description ? (
                  <p className="m-0 text-xs text-stone-500" id={descriptionId}>
                    {description}
                  </p>
                ) : null}
              </div>

              <button
                aria-label="Fechar modal"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
                onClick={() => onOpenChange(false)}
                type="button"
              >
                ✕
              </button>
            </header>

            <div className="overflow-y-auto overflow-x-hidden px-6 py-5">{children}</div>
          </div>
        </FloatingFocusManager>
      </FloatingOverlay>
    </FloatingPortal>
  );
}
