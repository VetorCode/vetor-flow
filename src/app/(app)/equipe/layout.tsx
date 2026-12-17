import { AbasEquipe } from "./abas";

export default function EquipeLayout({ children }: LayoutProps<"/equipe">) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Equipe</h1>
        <p className="text-sm text-muted-foreground">
          Quem trabalha na agência, quem está online e como a equipe se
          organiza.
        </p>
      </div>
      <AbasEquipe />
      {children}
    </div>
  );
}
