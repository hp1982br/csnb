# CSNB Associados

Portal dos associados do **Clube Social Negro de Brasília** (Meu CSNB) e Gestão da Diretoria.

O associado entra com o e-mail do cadastro e um **código de 6 números enviado pelo WorkOS**. Depois de entrar, vê só os próprios dados:

- a situação ("Pago até dez/26", "Em conferência", "Faltam R$ 100,00");
- o histórico de competências e os pagamentos recebidos;
- o Pix copia e cola com valor preenchido e a chave CNPJ;
- a carteirinha;
- formulários para falar com a Diretoria.

Segue a *Especificação do backend* do CSNB Associados e a identidade visual *CSNB · Identidade do app*.

## Como funciona

```
Associado ──e-mail──▶ POST /api/auth/codigo ──▶ WorkOS envia o código (Magic Auth)
          ──código──▶ POST /api/auth/entrar ──▶ WorkOS confere ──▶ sessão (cookie HttpOnly)
          ──────────▶ GET  /api/me/financeiro ──▶ situação calculada pelo razão

Tesouraria ──backup JSON──▶ POST /api/admin/tesouraria/importar ──▶ razão ──▶ situação de cada associado
```

- **Entrada.** Só pede código ao WorkOS quem pode entrar: associado ativo, pessoa com papel na Diretoria ou e-mail em `ADMIN_EMAILS`. A resposta é a mesma para qualquer e-mail, para não revelar quem é associado. O código é conferido no servidor com a chave secreta.
- **Vínculo.** O e-mail prova controle do e-mail, não titularidade do cadastro. Só há vínculo quando o e-mail pertence a um único cadastro. Se o e-mail aparece em mais de um cadastro, a pessoa entra com o acesso "em revisão" e não vê dados financeiros.
- **Situação.** `src/razao.js` traz as mesmas regras da ferramenta da Tesouraria:
  - mensalidade de R$ 50 com vencimento no dia 20;
  - adesão de R$ 55 com o mês de adesão isento;
  - competências mais antigas cobertas primeiro e sobra como crédito;
  - pendência só depois da conciliação;
  - nov/2024 a abr/2025 como "Quitado (provisório)".

  A Diretoria importa o **backup completo da Tesouraria** e o servidor guarda, por associado, só o que ele vê: nada de CPF, telefone ou linhas de extrato.
- **Clube em Movimento.** A tela inicial mostra a programação da [Agenda Preta](https://agendapreta.heitorp.chatgpt.site), iniciativa do CSNB, em duas abas: **Agenda DF** (DF e RIDE, próximos 30 dias) e **Clubes** (clubes sociais negros do Brasil, próximos 60 dias). O servidor consulta a API pública da Agenda Preta (`/api/agenda`), guarda por 15 minutos e, se ela cair, mostra a última versão carregada. "Quero ir" fica guardado só no aparelho da pessoa. Troque o endereço com `AGENDA_PRETA_URL`.
- **Papéis.** Administração, Tesouraria, Projetos e Comunicação. Os papéis são conferidos em cada rota no servidor. A Administração inicial vem de `ADMIN_EMAILS`, e as demais pessoas recebem papéis pela tela Papéis.
- **Auditoria.** Entradas, importações, visões espelhadas, contatos e papéis ficam registrados, sem e-mail nem CPF.

## Configurar o WorkOS

1. Em [dashboard.workos.com](https://dashboard.workos.com), abra **Authentication → Methods** e ative **Magic Auth**.
2. Em **Branding**, coloque o nome e a logo do Clube. Em **Domains/Emails**, configure o domínio de envio para o e-mail sair com o nome do Clube.
3. Em **API Keys**, copie a `API Key` (secreta) e o `Client ID` para `WORKOS_API_KEY` e `WORKOS_CLIENT_ID`.

O código vale 10 minutos e só pode ser usado uma vez; o WorkOS cuida do envio. O portal também limita as tentativas:

- pedidos de código: 3 por e-mail a cada 10 minutos e 20 por IP;
- tentativas de entrar: 5 por e-mail a cada 15 minutos e 30 por IP.

## Publicar no Render (recomendado)

O arquivo `render.yaml` cria o servidor e o banco PostgreSQL de uma vez.

1. Em [render.com](https://render.com), entre com a conta do GitHub e clique em **New → Blueprint**.
2. Escolha o repositório `hp1982br/csnb` e o ramo do portal.
3. O Render pede três valores: `WORKOS_API_KEY`, `WORKOS_CLIENT_ID` e `ADMIN_EMAILS`. O banco e o endereço do portal são preenchidos sozinhos.
4. Clique em **Apply** e aguarde alguns minutos. O endereço fica parecido com `https://csnb-associados.onrender.com`.

Planos previstos no `render.yaml`: servidor `starter` e banco `basic-256mb` (pagos, cobrados por mês pelo Render). O banco gratuito do Render é apagado depois de 30 dias e não serve para dados reais.

Para usar um domínio próprio, por exemplo `associados.csnb.org.br`, cadastre-o em **Settings → Custom Domains** no Render e defina `APP_URL` com esse endereço.

## Rodar

Requisitos: Node 20+ e PostgreSQL 14+.

```bash
cp .env.example .env   # preencha os valores
npm ci
npm run migrate        # cria as tabelas (o servidor também aplica ao iniciar)
npm start
```

Com Docker: `docker build -t csnb . && docker run --env-file .env -p 3000:3000 csnb`.

Serve em qualquer hospedagem Node com PostgreSQL (Render, Railway, Fly.io, uma VPS). Use HTTPS. Atrás de proxy, `TRUST_PROXY` diz quantos há na frente.

## Primeiro uso

1. Entre com um e-mail de `ADMIN_EMAILS`. Sem cadastro de associado, você cai direto na Gestão da Diretoria.
2. Na Tesouraria, abra **Configurações → Backup completo (JSON)** e importe o arquivo em **Importar**. O resumo mostra quem ficou sem e-mail (essas pessoas não conseguem entrar até a Tesouraria completar o cadastro).
3. Em **Contatos**, informe o WhatsApp e o e-mail da Diretoria e o link do grupo oficial.
4. Em **Papéis**, conceda Tesouraria ou Administração a quem vai ajudar.
5. Divulgue o endereço do portal. Cada associado entra com o próprio e-mail.

Repita o passo 2 sempre que fechar uma conciliação na Tesouraria. O mesmo arquivo não entra duas vezes.

## Testes

```bash
TEST_DATABASE_URL=postgres://localhost/csnb_teste npm test
```

Use um banco descartável: os testes apagam e recriam o esquema `public`. O WorkOS é simulado nos testes.

## Estrutura

| Caminho | O que é |
| --- | --- |
| `src/server.js` | Inicia o servidor, aplica migrações e liga o WorkOS |
| `src/app.js` | Rotas: autenticação, associado, Diretoria |
| `src/razao.js` | Razão de competências (as regras da Tesouraria) |
| `src/db.js` | Conexão e migrações versionadas |
| `migrations/` | Esquema do banco |
| `public/` | Telas do Meu CSNB e da Gestão da Diretoria |
| `test/` | Testes do razão e da API |

## O que ainda não está aqui

Segundo as prioridades P1 e P2 da especificação, faltam:

- o importador de extratos do BB direto no servidor, que substitui o backup da Tesouraria;
- lembretes por e-mail;
- regularização com aprovação e aceite;
- fechamento mensal;
- troca de e-mail pelo associado;
- consentimentos;
- participação com registro;
- Conexões;
- convites.

Hoje as mensagens do associado para a Diretoria saem pelo WhatsApp ou e-mail dele, sem ficar guardadas no portal.
