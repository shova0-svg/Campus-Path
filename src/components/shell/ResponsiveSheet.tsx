import { useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useShellViewport } from "@/hooks/use-shell-viewport";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  /** Class applied to the panel. */
  className?: string;
  /** Width of the side sheet on laptop and wider. */
  sheetWidth?: string;
}

/**
 * A panel that slides up from the bottom on a phone and docks to the right
 * edge on laptop and wider screens.
 *
 * This suits filters and forms: on a phone they take the bottom of the
 * screen where the thumb is, and on a desktop they sit beside the content
 * they filter instead of covering it.
 *
 * The first render always uses the bottom sheet so the server-rendered
 * markup and the first client render match.
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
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
        <DialogContent
          className={cn(
            // The bottom sheet takes the full width of the screen. `max-w-none`
            // is needed because the dialog's own default caps it at 32rem, and
            // `min-w-0` on the track stops a wide child (a chip row, a select
            // and a button side by side) from pushing the content past the
            // right edge: a grid track's automatic minimum is its content's
            // min-content width, so the track grew past the screen and the
            // far side was cut off.
            "fixed bottom-0 left-0 top-auto w-full max-w-none translate-x-0 translate-y-0 rounded-t-3xl border-t bg-background p-5",
            "min-w-0 grid-cols-[minmax(0,1fr)]",
            className,
          )}
        >
          <DialogHeader className="min-w-0">
            <DialogTitle className="pr-8">{title}</DialogTitle>
          </DialogHeader>
          <div className="min-w-0">{children}</div>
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
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}
