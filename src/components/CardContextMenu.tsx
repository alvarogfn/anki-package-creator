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
  open: boolean;
  position: { x: number; y: number } | null;
  cardLabel: string;
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function CardContextMenu({
  open,
  position,
  cardLabel,
  onClose,
  onDuplicate,
  onDelete,
}: CardContextMenuProps) {
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: (next) => {
      if (!next) onClose();
    },
    placement: "right-start",
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    if (!position) return;
    refs.setPositionReference({
      getBoundingClientRect() {
        return {
          width: 0,
          height: 0,
          x: position.x,
          y: position.y,
          top: position.y,
          left: position.x,
          right: position.x,
          bottom: position.y,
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
            type="button"
            role="menuitem"
            onClick={() => {
              onDuplicate();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900"
          >
            Duplicar card
          </button>

          <button
            id="ctx-menu-delete-card"
            type="button"
            role="menuitem"
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 hover:text-red-800"
          >
            Deletar card
          </button>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>
  );
}
