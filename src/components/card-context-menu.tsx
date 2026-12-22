import { useEffect } from "react";

import {
  FloatingFocusManager,
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from "@floating-ui/react";

interface CardContextMenuProps {
  cardLabel: string;
  onClose: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  open: boolean;
  position: { x: number; y: number } | null;
}

export function CardContextMenu({
  cardLabel,
  onClose,
  onDelete,
  onDuplicate,
  open,
  position,
}: CardContextMenuProps) {
  const { context, floatingStyles, refs } = useFloating({
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    onOpenChange: (next) => {
      if (!next) onClose();
    },
    open,
    placement: "right-start",
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    if (!position) return;
    refs.setPositionReference({
      getBoundingClientRect() {
        return {
          bottom: position.y,
          height: 0,
          left: position.x,
          right: position.x,
          top: position.y,
          width: 0,
          x: position.x,
          y: position.y,
        };
      },
    });
  }, [position, refs]);

  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "menu" });
  const { getFloatingProps } = useInteractions([dismiss, role]);

  if (!open || !position) {
    return null;
  }

  return (
    <FloatingPortal>
      <FloatingFocusManager context={context} modal={false}>
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          {...getFloatingProps()}
          aria-label={`Ações para ${cardLabel}`}
          className="z-50 w-56 max-w-xs overflow-hidden rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg"
        >
          <p className="m-0 mb-1 truncate border-b border-stone-100 px-2.5 py-1.5 text-[11px] font-medium text-stone-500">
            {cardLabel}
          </p>

          <button
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900"
            onClick={() => {
              onDuplicate();
              onClose();
            }}
            role="menuitem"
            type="button"
          >
            Duplicar card
          </button>

          <button
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 hover:text-red-800"
            id="ctx-menu-delete-card"
            onClick={() => {
              onDelete();
              onClose();
            }}
            role="menuitem"
            type="button"
          >
            Deletar card
          </button>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>
  );
}
