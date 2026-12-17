"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const TEXTO =
  "Você tem alterações que ainda não foram salvas. Sair agora vai perder o que você digitou.\n\nOK = sair sem salvar. Cancelar = ficar na página.";

// Estado único da página aberta: há algo digitado e ainda não salvo?
let sujo = false;
// Entrada extra no histórico que usamos para segurar o botão Voltar do navegador.
let sentinela = false;

function marcarSujo() {
  if (sujo) return;
  sujo = true;
  if (!sentinela) {
    // mantém o estado do roteador do Next (__NA e árvore), senão ele recarrega a página ao voltar
    window.history.pushState(window.history.state, "", window.location.href);
    sentinela = true;
  }
}

/** O que estava digitado já foi gravado fora do envio comum do formulário. */
export function limpar() {
  sujo = false;
}

/**
 * Botão "Cancelar" de uma edição: descarta o que foi digitado e volta, sem perguntar de novo.
 * Usa o histórico (e não um link) porque a edição pode ter vindo de qualquer tela.
 */
export function voltarSemAviso() {
  limpar();
  window.history.go(sentinela ? -2 : -1);
}

/**
 * Impede sair de um cadastro ou edição sem salvar ou cancelar: atualizar, fechar a aba, voltar do
 * navegador e clicar em outro menu ou link pedem confirmação enquanto houver algo digitado.
 * Vale para todo formulário de gravação (POST) e para telas marcadas com data-aviso-sair. Buscas e
 * filtros (formulário GET, role="search" ou data-sem-aviso) não contam.
 */
export function AvisoSairSemSalvar() {
  const caminho = usePathname();

  // trocou de tela: o que estava digitado ficou para trás
  useEffect(() => {
    limpar();
    sentinela = false;
  }, [caminho]);

  useEffect(() => {
    const aoDigitar = (e: Event) => {
      if (!e.isTrusted) return;
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.closest("[data-sem-aviso]")) return;
      const form = el.closest("form");
      if (form) {
        if (form.method.toLowerCase() === "get") return;
        if (form.getAttribute("role") === "search") return;
      } else if (!el.closest("[data-aviso-sair]")) return;
      marcarSujo();
    };
    const aoEnviar = () => limpar();
    const aoFechar = (e: BeforeUnloadEvent) => {
      if (!sujo) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const aoClicar = (e: MouseEvent) => {
      if (!sujo || e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      if (a.hasAttribute("data-sem-aviso")) return;
      const destino = new URL(a.href, window.location.href);
      if (destino.origin === window.location.origin) {
        if (
          destino.pathname === window.location.pathname &&
          destino.search === window.location.search
        )
          return;
      } else if (a.target === "_blank") return;
      if (!window.confirm(TEXTO)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      limpar();
    };
    const aoVoltar = () => {
      if (!sujo) return;
      if (window.confirm(TEXTO)) {
        limpar();
        sentinela = false;
        window.history.back();
      } else {
        window.history.pushState(
          window.history.state,
          "",
          window.location.href,
        );
      }
    };

    document.addEventListener("input", aoDigitar, true);
    document.addEventListener("change", aoDigitar, true);
    document.addEventListener("submit", aoEnviar, true);
    document.addEventListener("click", aoClicar, true);
    window.addEventListener("beforeunload", aoFechar);
    window.addEventListener("popstate", aoVoltar);
    return () => {
      document.removeEventListener("input", aoDigitar, true);
      document.removeEventListener("change", aoDigitar, true);
      document.removeEventListener("submit", aoEnviar, true);
      document.removeEventListener("click", aoClicar, true);
      window.removeEventListener("beforeunload", aoFechar);
      window.removeEventListener("popstate", aoVoltar);
    };
  }, []);

  return null;
}
