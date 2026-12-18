import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Graphite (dark, the default) or Paper (light). The icon names the theme you switch to. */
export function ThemeToggle({ className }: { className?: string }) {
  const paper = useTheme() === "paper";
  const label = paper ? "Switch to Graphite (dark)" : "Switch to Paper (light)";
  return (
    <Button
      size="sm"
      className={cn("theme-toggle", className)}
      aria-label="Light theme"
      aria-pressed={paper}
      title={label}
      onClick={() => setTheme(paper ? "graphite" : "paper")}
    >
      <span className="theme-toggle-icon" data-theme-icon={paper ? "moon" : "sun"} key={label}>
        {paper ? <Moon className="size-4" /> : <Sun className="size-4" />}
      </span>
    </Button>
  );
}
