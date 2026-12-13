import Link from "next/link";
import { Marca } from "@/components/marca";
import { VERSAO_TERMO } from "@/lib/termo";

export type Secao = { titulo: string; paragrafos: string[]; itens?: string[] };

/**
 * Texto-base dos documentos legais do Vetor Flow (Lei 13.709/2018, a LGPD, e Marco Civil da Internet).
 * É um ponto de partida: precisa de revisão de advogado antes de ser tratado como definitivo.
 */
export const TERMOS_DE_USO: Secao[] = [
  {
    titulo: "1. Sobre o Vetor Flow",
    paragrafos: [
      "O Vetor Flow é um sistema online para agências organizarem clientes, contratos, pedidos, produção, aprovações e relatórios. Ele é operado pela Vetor Digital.",
      "Ao criar uma conta ou entrar no sistema, você declara que leu e concorda com estes termos e com a Política de Privacidade.",
    ],
  },
  {
    titulo: "2. Quem pode usar",
    paragrafos: [
      "O uso é para pessoas maiores de 18 anos e com capacidade legal, que atuem em uma agência (equipe) ou em um cliente de agência. Cada pessoa usa o próprio acesso e é responsável por ele.",
    ],
    itens: [
      "Não compartilhe seu acesso nem o link de entrada que chega ao seu e-mail.",
      "Informe dados verdadeiros e mantenha seu cadastro atualizado.",
      "Avise a agência se perder o acesso ao e-mail cadastrado.",
    ],
  },
  {
    titulo: "3. Agências, clientes e conteúdo",
    paragrafos: [
      "Cada agência administra a própria conta: convida pessoas, define cargos e permissões e decide quais clientes e informações cadastrar. Os dados de uma agência não aparecem para outra agência.",
      "O conteúdo enviado ao sistema (arquivos, briefings, marcas, comentários, relatórios) continua sendo de quem o enviou. Quem envia declara ter o direito de usar esse material e é responsável por ele.",
    ],
  },
  {
    titulo: "4. Uso adequado",
    paragrafos: ["Não é permitido usar o Vetor Flow para:"],
    itens: [
      "enviar conteúdo ilegal, ofensivo, que viole direitos de terceiros ou contenha vírus;",
      "tentar acessar dados de outras agências ou contas, ou burlar as permissões do sistema;",
      "sobrecarregar, copiar em massa ou desmontar o sistema.",
    ],
  },
  {
    titulo: "5. Disponibilidade e mudanças",
    paragrafos: [
      "Trabalhamos para manter o sistema disponível, mas ele pode ficar fora do ar por manutenção ou por falhas de serviços de terceiros. Podemos melhorar, mudar ou retirar funções. Mudanças importantes neste termo geram um novo pedido de aceite.",
    ],
  },
  {
    titulo: "6. Encerramento",
    paragrafos: [
      "A agência pode pedir o encerramento da conta e a exclusão dos dados, seguindo as regras da Política de Privacidade. Podemos suspender acessos que violem estes termos, avisando o responsável sempre que possível.",
    ],
  },
  {
    titulo: "7. Responsabilidade",
    paragrafos: [
      "O Vetor Flow é uma ferramenta de organização. As decisões, entregas, aprovações e cobranças entre agência e cliente são de responsabilidade das partes. Não respondemos por prejuízos causados por uso fora destes termos ou por informações incorretas inseridas por usuários.",
    ],
  },
  {
    titulo: "8. Lei aplicável",
    paragrafos: [
      "Estes termos seguem as leis do Brasil. Eventuais conflitos serão resolvidos no foro da comarca de domicílio do usuário consumidor ou, nos demais casos, no foro da sede da Vetor Digital.",
    ],
  },
];

export const POLITICA_DE_PRIVACIDADE: Secao[] = [
  {
    titulo: "1. Quem é responsável pelos dados",
    paragrafos: [
      "Para os dados de cadastro das pessoas que usam o sistema, o controlador é a Vetor Digital, operadora do Vetor Flow.",
      "Para os dados que cada agência cadastra sobre os próprios clientes (contatos, contratos, pedidos, arquivos), a agência é a controladora e o Vetor Flow atua como operador, tratando esses dados apenas para prestar o serviço.",
      "Encarregado pelo tratamento de dados pessoais (DPO): a ser informado pela Vetor Digital neste endereço antes da divulgação oficial.",
    ],
  },
  {
    titulo: "2. Quais dados tratamos",
    paragrafos: [],
    itens: [
      "Cadastro: nome, e-mail, telefone/WhatsApp, foto e, se você informar, CPF (visível só para você).",
      "Uso do sistema: agência e cargo, pedidos, comentários, aprovações, notificações e registros de ações (quem fez o quê e quando).",
      "Conteúdo enviado: arquivos, marcas, briefings, referências e relatórios.",
      "Aceite deste termo: qual versão você aceitou e quando.",
      "Dados técnicos: o necessário para manter você conectado (cookie de sessão) e para a segurança do serviço.",
    ],
  },
  {
    titulo: "3. Para que usamos e em que base legal",
    paragrafos: [],
    itens: [
      "Criar e manter sua conta e permitir o trabalho da agência com seus clientes: execução de contrato (art. 7º, V, da LGPD).",
      "Enviar avisos do sistema por notificação e e-mail: execução de contrato e legítimo interesse; você pode desligar os avisos por e-mail no seu perfil.",
      "Segurança, prevenção a fraudes e registro de ações: legítimo interesse e cumprimento de obrigação legal.",
      "Guardar seu aceite deste termo: cumprimento de obrigação legal e exercício regular de direitos.",
    ],
  },
  {
    titulo: "4. Com quem compartilhamos",
    paragrafos: [
      "Não vendemos dados pessoais. Usamos fornecedores de infraestrutura para o sistema funcionar: hospedagem do banco de dados e dos arquivos (Supabase), hospedagem do aplicativo (Vercel) e envio de e-mails. Esses fornecedores tratam os dados só para nos prestar o serviço, e alguns podem armazená-los fora do Brasil, com as garantias previstas na LGPD.",
      "Dentro do sistema, cada pessoa vê apenas o que o cargo dela permite: a equipe da agência vê os clientes da agência, e o cliente vê apenas o que é dele.",
    ],
  },
  {
    titulo: "5. Por quanto tempo guardamos",
    paragrafos: [
      "Guardamos os dados enquanto a conta da agência estiver ativa. Quando algo é excluído no sistema, a exclusão é lógica: o item some da tela, mas pode ser mantido por um período para segurança, recuperação e obrigações legais. A exclusão definitiva da conta da agência segue um processo com confirmação de todos os donos.",
    ],
  },
  {
    titulo: "6. Seus direitos",
    paragrafos: ["Pela LGPD (art. 18), você pode pedir:"],
    itens: [
      "confirmação de que tratamos seus dados e acesso a eles;",
      "correção de dados incompletos ou errados (parte disso você mesmo faz em Minha conta);",
      "anonimização, bloqueio ou eliminação de dados desnecessários ou tratados fora da lei;",
      "portabilidade, informação sobre compartilhamento e revogação de consentimento quando houver;",
      "revisão e explicação sobre o tratamento dos seus dados.",
    ],
  },
  {
    titulo: "7. Segurança",
    paragrafos: [
      "Usamos conexão criptografada, controle de acesso por cargo, isolamento dos dados entre agências e registro de ações. Nenhum sistema é totalmente livre de risco; em caso de incidente que possa causar dano relevante, avisaremos as pessoas e a autoridade, conforme a lei.",
    ],
  },
  {
    titulo: "8. Cookies",
    paragrafos: [
      "Usamos apenas cookies necessários para manter você conectado. Não usamos cookies de publicidade.",
    ],
  },
  {
    titulo: "9. Mudanças nesta política",
    paragrafos: [
      "Quando este texto mudar de forma relevante, a data da versão muda e pedimos um novo aceite no seu próximo acesso.",
    ],
  },
];

function formatarVersao(v: string) {
  const [a, m, d] = v.split("-");
  return `${d}/${m}/${a}`;
}

/** Página de documento legal: pública, sem login. */
export function DocumentoLegal({
  titulo,
  secoes,
  outro,
}: {
  titulo: string;
  secoes: Secao[];
  outro: { href: string; rotulo: string };
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-5 py-10">
      <Link href="/login" aria-label="Voltar ao Vetor Flow" className="self-start">
        <Marca largura={150} />
      </Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Versão de {formatarVersao(VERSAO_TERMO)} ·{" "}
          <Link href={outro.href} className="font-semibold text-primary hover:underline">
            {outro.rotulo}
          </Link>
        </p>
      </header>
      {secoes.map((s) => (
        <section key={s.titulo} className="flex flex-col gap-2 text-sm leading-relaxed">
          <h2 className="text-base font-semibold">{s.titulo}</h2>
          {s.paragrafos.map((p) => (
            <p key={p}>{p}</p>
          ))}
          {s.itens && (
            <ul className="list-disc space-y-1 pl-5">
              {s.itens.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}
