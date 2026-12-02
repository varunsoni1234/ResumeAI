import { Check, ChevronDown, Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppTheme } from "@/context/ThemeContext";

const ThemeToggle = ({ compact = false }: { compact?: boolean }) => {
  const { themeId, currentTheme, themes, setTheme } = useAppTheme();

  const lightThemes = themes.filter((t) => t.mode === "light");
  const darkThemes = themes.filter((t) => t.mode === "dark");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-xl px-2.5 gap-2 bg-card/70 hover:bg-card border-border/80 backdrop-blur-sm"
          aria-label="Select application color theme"
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-white/40 shadow-xs shrink-0"
            style={{ background: currentTheme.swatches[1] }}
          />
          {!compact && (
            <span className="hidden lg:inline text-xs font-medium text-foreground max-w-[110px] truncate">
              {currentTheme.name}
            </span>
          )}
          <Palette className="h-3.5 w-3.5 text-muted-foreground lg:hidden" />
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 rounded-2xl p-1.5">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-2.5 py-1.5">
          <Sun className="h-3.5 w-3.5 text-amber-500" /> Light Themes
        </DropdownMenuLabel>
        {lightThemes.map((t) => {
          const active = themeId === t.id;
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={() => void setTheme(t.id)}
              className={`cursor-pointer rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 ${
                active ? "bg-accent text-accent-foreground" : ""
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex -space-x-1 shrink-0">
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full border border-border/80"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight truncate">{t.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{t.description}</p>
                </div>
              </div>
              {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}

        <DropdownMenuSeparator className="my-1.5" />

        <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-2.5 py-1.5">
          <Moon className="h-3.5 w-3.5 text-indigo-400" /> Dark Themes
        </DropdownMenuLabel>
        {darkThemes.map((t) => {
          const active = themeId === t.id;
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={() => void setTheme(t.id)}
              className={`cursor-pointer rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 ${
                active ? "bg-accent text-accent-foreground" : ""
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex -space-x-1 shrink-0">
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full border border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight truncate">{t.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{t.description}</p>
                </div>
              </div>
              {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ThemeToggle;
