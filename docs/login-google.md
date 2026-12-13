# Como ligar o "Continuar com o Google"

O botão já está no código e fica escondido. Ele só aparece quando a variável `LOGIN_GOOGLE` vale `1`.
Nenhuma senha ou chave vai para o código ou para o chat: tudo é colado direto nos sites abaixo.

## 1. Criar a credencial no Google (console.cloud.google.com)

1. Entre com a conta Google da Vetor Digital e escolha (ou crie) um projeto no topo da página.
2. Menu **APIs e serviços > Tela de permissão OAuth** (ou "Google Auth Platform"): tipo **Externo**, nome do app
   "Vetor Flow", e-mail de suporte, logo opcional. Em "Domínios autorizados" coloque `vetordigital.com.br`
   e, nos links de privacidade e termos, `https://flow.vetordigital.com.br/privacidade` e `/termos`.
   Depois clique em **Publicar app** (sair do modo de teste) para qualquer pessoa conseguir entrar.
3. Menu **APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth**, tipo **Aplicativo da Web**.
4. Em **URIs de redirecionamento autorizados** cole o endereço de retorno do Supabase. Ele aparece em
   Supabase > Authentication > Sign In / Providers > Google, no campo "Callback URL (for OAuth)"
   (algo como `https://hihezrdbthnnhucjnqnz.supabase.co/auth/v1/callback`).
5. Clique em Criar. O Google mostra o **ID do cliente** e a **chave secreta do cliente**.

## 2. Ligar no Supabase

1. supabase.com > projeto do Vetor Flow > **Authentication > Sign In / Providers > Google**.
2. Ative, cole o ID do cliente e a chave secreta, e salve.
3. Em **Authentication > URL Configuration**, confira se `https://flow.vetordigital.com.br/**` está em "Redirect URLs".

## 3. Mostrar o botão (Vercel)

1. vercel.com > projeto > **Settings > Environment Variables**.
2. Crie `LOGIN_GOOGLE` com o valor `1`, ambiente **Production**, e salve.
3. Faça um **Redeploy** (Deployments > últimos três pontinhos > Redeploy).

## Como testar

Abra `flow.vetordigital.com.br/login` numa janela anônima: deve aparecer "Continuar com o Google".
Entre com uma conta Google que ainda não existe no sistema (cria a conta, pede o termo e o perfil) e
com uma que já existe pelo mesmo e-mail (entra na conta que já existia, com as mesmas agências).
