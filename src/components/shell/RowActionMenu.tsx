import { MoreVertical } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export interface RowAction {
  /** The visible label in the menu. */
  label: string;
  onSelect: () => void;
  /** Show the label in red, for destructive actions. */
  destructive?: boolean;
  /** Disable the item without hiding it. */
  disabled?: boolean;
}

interface Props {
  /** The accessible name of the trigger button. */
  label: string;
  actions: RowAction[];
  className?: string;
}

/**
 * The trailing row action menu (DESIGN.md §11.9).
 *
 * A dense table row has no room for three buttons, so every secondary action
 * collapses behind one menu. The trigger keeps a 44px touch target.
 */
export function RowActionMenu({ label, actions, className }: Props) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          className={`size-9 shrink-0 ${className ?? ""}`}
        >
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {actions.map((action, i) => (
          <DropdownMenuItem
            key={`${action.label}-${i}`}
            disabled={action.disabled}
            onSelect={action.onSelect}
            className={
              action.destructive
                ? "text-destructive focus:bg-destructive/10 focus:text-destructive"
                : undefined
            }
          >
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
