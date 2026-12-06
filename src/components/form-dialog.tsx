"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

// Form window: Dialog from lg, bottom Drawer below (docs/07-design-system.md). Unlike ResponsiveDialog
// (a confirmation with one action) the caller supplies the footer buttons.

export interface FormDialogProps {
  open: boolean;
  /** Called when the user dismisses the window (Esc, overlay, swipe). Ignored while busy. */
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  busy?: boolean;
  wide?: boolean;
}

export function FormDialog({ open, onClose, title, description, children, footer, busy = false, wide = false }: FormDialogProps) {
  const isMobile = useIsMobile();
  const change = (o: boolean) => {
    if (!o && !busy) onClose();
  };

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={change} repositionInputs={false}>
        <DrawerContent className="max-h-[94dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">{children}</div>
          <DrawerFooter className="border-t pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent
        className={cn("flex max-h-[90dvh] flex-col gap-4", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}
        onInteractOutside={(e) => busy && e.preventDefault()}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">{children}</div>
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
