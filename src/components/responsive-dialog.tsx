"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";

// Confirmation dialog from lg, bottom drawer below (docs/07-design-system.md).
// The dialog does not close by itself on confirm: the caller closes it when the action succeeds.

export interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
  confirmDisabled?: boolean;
  destructive?: boolean;
}

export function ResponsiveDialog({
  open,
  onClose,
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  pending = false,
  confirmDisabled = false,
  destructive = false,
}: ResponsiveDialogProps) {
  const isMobile = useIsMobile();
  const close = () => {
    if (!pending) onClose();
  };
  const confirm = (
    <Button
      className="min-h-11 lg:min-h-9"
      variant={destructive ? "destructive" : "default"}
      onClick={onConfirm}
      disabled={pending || confirmDisabled}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? "Sending…" : confirmLabel}
    </Button>
  );
  const cancel = (
    <Button variant="outline" className="min-h-11 lg:min-h-9" onClick={close} disabled={pending}>
      Cancel
    </Button>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(o) => !o && close()}>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
          </DrawerHeader>
          <div className="overflow-y-auto px-4">{children}</div>
          <DrawerFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">
            {confirm}
            {cancel}
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          {cancel}
          {confirm}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The exact JSON body a confirmation will send, for "what will be sent" previews. */
export function RequestPreview({ method, path, body }: { method: string; path: string; body: unknown }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-xs font-semibold text-muted-foreground">Will be sent to HolidayTaxis</p>
      <pre className="max-h-56 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        <span className="font-bold">
          {method} {path}
        </span>
        {"\n"}
        {JSON.stringify(body, null, 2)}
      </pre>
    </div>
  );
}
