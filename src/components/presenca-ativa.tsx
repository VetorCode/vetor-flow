"use client";

import { useEffect } from "react";
import { registrarPresenca } from "@/app/(app)/equipe/actions";

const A_CADA_MS = 60_000;

/** Avisa o sistema, a cada minuto, que esta pessoa está com a aba aberta e à vista. */
export function PresencaAtiva() {
  useEffect(() => {
    const avisar = () => {
      if (document.visibilityState === "visible") void registrarPresenca();
    };
    avisar();
    const id = window.setInterval(avisar, A_CADA_MS);
    document.addEventListener("visibilitychange", avisar);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", avisar);
    };
  }, []);
  return null;
}
