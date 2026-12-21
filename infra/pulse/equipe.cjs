// O nono dígito pode estar ausente no JID brasileiro enviado pela Evolution.
function telefone(numero) {
  return numero.replace(/^(55\d{2})9(\d{8})$/, "$1$2");
}

function identificarEquipe(configuracao) {
  const porTelefone = new Map();
  for (const { numero, nome, papel } of JSON.parse(configuracao)) {
    if (!/^55\d{10,11}$/.test(numero) || !nome?.trim() ||
        !["operacao_vetor", "cs_vetor"].includes(papel) || porTelefone.has(telefone(numero))) {
      throw Error("Cadastro de equipe Pulse inválido");
    }
    porTelefone.set(telefone(numero), { nome, papel });
  }
  if (!porTelefone.size) throw Error("Equipe Pulse vazia");
  return (sender) => {
    const numero = /^(\d+)(?::\d+)?@s\.whatsapp\.net$/.exec(sender)?.[1];
    return numero ? porTelefone.get(telefone(numero)) : undefined;
  };
}

module.exports = identificarEquipe;
