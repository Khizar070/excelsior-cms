"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRef, useState, type ComponentProps, type Ref } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password field with a show/hide button inside it on the right (docs/08-screens.md, Login).
 * The button is type="button" (never submits), keyboard reachable, labelled "Show password" /
 * "Hide password" with aria-pressed. A mouse or touch press does not take focus from the field, and
 * the caret and selection are put back after the type changes. 44 px touch target, 36 px from lg
 * where the settings inputs are 36 px high. Takes every Input prop, including react-hook-form's ref.
 */
export function PasswordInput({ className, ref, disabled, ...props }: Omit<ComponentProps<typeof Input>, "type">) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function setRefs(el: HTMLInputElement | null) {
    inputRef.current = el;
    assignRef(ref, el);
  }

  function toggle() {
    const el = inputRef.current;
    const focused = el !== null && document.activeElement === el;
    const start = el?.selectionStart ?? null;
    const end = el?.selectionEnd ?? null;
    const direction = el?.selectionDirection ?? undefined;
    flushSync(() => setVisible((v) => !v)); // the type has changed when this returns
    if (el && focused && start !== null && end !== null) el.setSelectionRange(start, end, direction);
  }

  return (
    <div className="relative">
      <Input {...props} ref={setRefs} type={visible ? "text" : "password"} disabled={disabled} className={cn("pr-12 lg:pr-10", className)} />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute inset-y-0 right-0 my-auto size-11 rounded-lg text-muted-foreground hover:text-foreground lg:size-9"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={props.id}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()} // keep focus (and the caret) in the field
        onClick={toggle}
      >
        {visible ? <EyeOff className="size-5 lg:size-4" aria-hidden /> : <Eye className="size-5 lg:size-4" aria-hidden />}
      </Button>
    </div>
  );
}

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}
