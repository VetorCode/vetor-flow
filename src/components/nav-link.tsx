"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function NavLink({
  href,
  className,
  title,
  children,
}: {
  href: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}) {
  const caminho = usePathname();
  const ativo =
    href === "/"
      ? caminho === "/"
      : caminho === href || caminho.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      title={title}
      aria-current={ativo ? "page" : undefined}
      className={cn(
        className,
        ativo
          ? "bg-accent font-semibold text-accent-foreground"
          : "text-secondary-foreground hover:bg-muted",
      )}
    >
      {children}
    </Link>
  );
}
