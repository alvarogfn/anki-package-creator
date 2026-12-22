import { useState } from "react";

import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from "@floating-ui/react";

interface TypstToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function TypstToggle({ checked, onChange }: TypstToggleProps) {
  const [tooltipOpen, setTooltipOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open: tooltipOpen,
    onOpenChange: setTooltipOpen,
    placement: "bottom",
    middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  const hover = useHover(context, { move: false });
  const click = useClick(context);
  const focus = useFocus(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "tooltip" });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    click,
    focus,
    dismiss,
    role,
  ]);

  return (
    <>
      <label
        ref={refs.setReference}
        {...getReferenceProps()}
        htmlFor="toggle-typst"
        className={[
          "typst-toggle-pill inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
          checked
            ? "typst-toggle-active border-teal-300 bg-teal-50 text-teal-900"
            : "border-stone-200 bg-white text-stone-700 hover:bg-stone-100",
        ].join(" ")}
      >
        <input
          id="toggle-typst"
          type="checkbox"
          checked={checked}
          onChange={(event) => {
            onChange(event.target.checked);
            setTooltipOpen(true);
          }}
          className="h-3.5 w-3.5 cursor-pointer accent-teal-600"
        />
        <span>Typst (SVG)</span>
      </label>

      {tooltipOpen ? (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="apc-tooltip z-50 max-w-xs rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs leading-relaxed text-stone-50 shadow-lg"
          >
            Fórmulas e gráficos em Typst viram <strong>SVG</strong> na exportação{" "}
            <code className="apc-tooltip-code rounded bg-stone-800 px-1 font-mono text-[11px]">
              .apkg
            </code>
            :
            <br />•{" "}
            <code className="apc-tooltip-code rounded bg-stone-800 px-1 font-mono text-[11px]">
              $math$
            </code>{" "}
            inline ·{" "}
            <code className="apc-tooltip-code rounded bg-stone-800 px-1 font-mono text-[11px]">
              $ math $
            </code>{" "}
            bloco ·{" "}
            <code className="apc-tooltip-code rounded bg-stone-800 px-1 font-mono text-[11px]">
              $$ ... $$
            </code>{" "}
            documento.
          </div>
        </FloatingPortal>
      ) : null}
    </>
  );
}
