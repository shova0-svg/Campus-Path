import { useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useShellViewport } from "@/hooks/use-shell-viewport";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Class applied to the dialog / sheet panel. */
  className?: string;
  /** Width of the side sheet on laptop and wider. */
  sheetWidth?: string;
}

/**
 * A dialog that becomes a side sheet on laptop and wider screens
 * (DESIGN.md §8).
 *
 * A modal centred over the page works well on a phone, but on a wide screen
 * it blocks the content behind it and forces the user to dismiss it before
 * they can compare what they were reading. The sheet docks to the right edge
 * and leaves the page visible.
 *
 * The first render always uses the dialog so the server-rendered markup and
 * the first client render match.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  sheetWidth = "sm:max-w-md",
}: Props) {
  const { mode, ready } = useShellViewport();
  const [isSheet, setIsSheet] = useState(false);

  useEffect(() => {
    if (!ready) return;
    setIsSheet(mode === "laptop");
  }, [mode, ready]);

  if (!isSheet) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={cn("max-h-[92dvh] overflow-y-auto", className)}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "shell-scroll w-full overflow-y-auto border-l border-border bg-surface p-6",
          sheetWidth,
          className,
        )}
      >
        <SheetHeader className="text-left">
          <SheetTitle>{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/**
 * The footer of a responsive dialog.
 *
 * It renders as a `DialogFooter` in the modal variant and as a `SheetFooter`
 * in the side-sheet variant, so the same markup works in both.
 */
export function ResponsiveDialogFooter({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { mode, ready } = useShellViewport();
  const [isSheet, setIsSheet] = useState(false);

  useEffect(() => {
    if (!ready) return;
    setIsSheet(mode === "laptop");
  }, [mode, ready]);

  if (isSheet) {
    return <SheetFooter className={className}>{children}</SheetFooter>;
  }
  return <DialogFooter className={className}>{children}</DialogFooter>;
}
