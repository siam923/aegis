import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TestTube2, ArrowRight, User, LogOut, Settings } from "lucide-react";
import { signOut } from "@/app/(auth)/auth";

interface HeaderProps {
  user?: {
    email?: string | null;
    name?: string | null;
  } | null;
}

export function Header({ user }: HeaderProps) {
  const isLoggedIn = !!user;

  return (
    <header className="px-6 py-4 flex items-center justify-between border-b border-border">
      <Link href="/" className="flex items-center gap-2">
        <div className="size-8 rounded-lg bg-primary flex items-center justify-center">
          <TestTube2 className="size-5 text-primary-foreground" />
        </div>
        <span className="text-xl font-bold tracking-tight text-foreground">
          AEGIS
        </span>
      </Link>

      {isLoggedIn ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-2">
              <div className="size-6 rounded-full bg-primary/10 flex items-center justify-center">
                <User size={14} className="text-primary" />
              </div>
              <span className="text-sm text-muted-foreground max-w-32 truncate">
                {user?.email || "Account"}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link href="/chat" className="cursor-pointer">
                Dashboard
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings" className="cursor-pointer">
                <Settings size={14} className="mr-2" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button
                  type="submit"
                  className="flex w-full items-center text-destructive"
                >
                  <LogOut size={14} className="mr-2" />
                  Sign Out
                </button>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Sign In
          </Link>
          <Link href="/register">
            <Button size="sm">
              Get Started
              <ArrowRight size={14} className="ml-1.5" />
            </Button>
          </Link>
        </div>
      )}
    </header>
  );
}

export default Header;
