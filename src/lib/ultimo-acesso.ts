/** "Último acesso: hoje às 14:05", "ontem", "há 5 dias" ou "nunca entrou". */
export function textoUltimoAcesso(
  iso: string | null,
  agora = new Date(),
): string {
  if (!iso) return "Nunca entrou no sistema";
  const data = new Date(iso);
  const dia = (d: Date) =>
    d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const hora = data.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  const dias = Math.round(
    (Date.parse(dia(agora)) - Date.parse(dia(data))) / 86_400_000,
  );
  if (dias <= 0) return `Último acesso: hoje às ${hora}`;
  if (dias === 1) return `Último acesso: ontem às ${hora}`;
  if (dias < 30) return `Último acesso: há ${dias} dias`;
  return `Último acesso: em ${data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
}
