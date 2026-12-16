"use client";

import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { Slot } from "radix-ui";
import { useFormStatus } from "react-dom";

import { cn } from "@/lib/utils";
import { buttonVariants } from "./button-variants";

function Button({
  className,
  variant,
  size,
  asChild = false,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  // botão de envio dentro de um formulário: mostra na hora que o clique valeu e evita clique duplo
  const { pending } = useFormStatus();
  const enviando =
    pending &&
    !asChild &&
    (props.type === undefined || props.type === "submit");
  return (
    <Comp
      data-slot="button"
      aria-busy={enviando || undefined}
      className={cn(
        buttonVariants({ variant, size, className }),
        enviando && "pointer-events-none cursor-progress opacity-70",
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {enviando && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button };
