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
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
};

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
}: ModalProps) {
  const { refs, context } = useFloating({
    open,
    onOpenChange,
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
        lockScroll
        className="z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[2px]"
      >
        <FloatingFocusManager context={context}>
          <div
            ref={refs.setFloating}
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            {...getFloatingProps()}
            className={`flex max-h-[85vh] w-full ${SIZE_CLASSES[size]} flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl`}
          >
            <header className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-4">
              <div className="flex flex-col gap-0.5">
                <h2
                  id={titleId}
                  className="m-0 text-lg font-semibold tracking-tight text-stone-900"
                >
                  {title}
                </h2>
                {description ? (
                  <p id={descriptionId} className="m-0 text-xs text-stone-500">
                    {description}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                aria-label="Fechar modal"
                onClick={() => onOpenChange(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"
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
