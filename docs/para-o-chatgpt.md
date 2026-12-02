# Instruções para o ChatGPT · Portal Meu CSNB

> Cole este texto no projeto do portal **Meu CSNB** (csnb-associados.heitorp.chatgpt.site) no ChatGPT e anexe:
> 1. `csnb-portal-referencia.zip`: o código de referência feito no Claude (servidor, telas e testes);
> 2. `CSNB___Identidade_do_app.zip`: a identidade visual oficial.
>
> Faça uma etapa por vez e confira o portal no ar depois de cada uma.

---

Você mantém o portal **Meu CSNB** (Clube Social Negro de Brasília). Vamos aplicar o que foi desenvolvido em paralelo, sem perder nada do que o portal já tem. Os anexos são a referência: o `.zip` de código mostra como cada parte foi feita e testada, e o `.zip` da identidade é a fonte da verdade visual.

Regras gerais:
- Não apague funções existentes (Tesouraria, extrato do BB, lembretes, participação, comunidade, conexões, convites, benefícios, planejamento). Mude a aparência e acrescente o que está abaixo.
- Autorização sempre no servidor. CPF e telefone nunca vão para telas de associado nem para logs.
- Linguagem acolhedora, em português do Brasil, falando com "você". Nunca "inadimplente". Quem está em conferência nunca vê dívida.

## Etapa 0 · Antes de tudo: exportar código e dados

A conta do ChatGPT será desativada. Antes de qualquer mudança:
1. Envie o **código completo** deste projeto para o GitHub `hp1982br/csnb`, num ramo novo chamado `portal-chatgpt`. Se não for possível, gere um `.zip` com todo o código.
2. Gere uma **exportação completa dos dados** em JSON ou CSV: associados, identidades, pagamentos e conciliações, competências, acordos, lembretes, participações, conversas e moderação, conexões, indicações, benefícios, planejamento e configurações. Inclua o esquema do banco (tabelas e campos).
3. Faça o mesmo com o projeto **Agenda Preta** (agendapreta.heitorp.chatgpt.site): código para `hp1982br/agenda-preta` (ou `.zip`) e exportação dos eventos e fontes.

## Etapa 1 · Identidade visual

Aplique a identidade do anexo `CSNB___Identidade_do_app.zip` em todas as telas. Leia o `README.md` dela primeiro. Pontos obrigatórios:

- **Cores:** use os tokens de `tokens.css` / `tokens.json`, com os temas Areia (claro, padrão) e Noite (escuro, por `prefers-color-scheme`).
  - Marca: café `#341707`, grafite `#2C2C2C`, caramelo `#BC8358` (só preenchimento, nunca texto), areia `#E3D4CB`, ouro `#FBAE45` (raro: o botão Pix é o único botão ouro).
  - Estados `ok`, `conf`, `pend` e `info` com os fundos `-bg`, sempre com palavra e ponto.
- **Fontes:** carregue do Google Fonts.
  - **Anton** para display, sempre em caixa alta e curta: CSNB, "PAGO ATÉ JUL/27", nome na carteirinha.
  - **Plus Jakarta Sans** para todo o resto: corpo em 16px, nada abaixo de 13px.
- **Componentes:** siga `components/*/README.md` e `components/bundle.css` (prefixo `cs-`):
  - Botao, Selo, CartaoSituacao, Carteirinha, Atalhos, Abas, NavInferior, Campo, Avatares, ItemAgenda, Aviso;
  - a composição de referência é `components/TelaInicio/preview.html`.
- **Tela inicial:** faixa `chrome` no topo com:
  - a logo circular (`assets/Marca/csnb-logo-circular.png`, até 64px);
  - "Que bom ter você aqui, {primeiro nome}!";
  - o CartaoSituacao em areia com texto café;
  - os Atalhos Financeiro, Carteirinha, Histórico e Participar.

  Abaixo vem a folha clara arredondada, e embaixo a navegação flutuante com o Pix ouro ao centro.
- **Padrão meandro:** `assets/Padrao/padrao-meandro.svg`, só na carteirinha e na tela de entrada, **nunca atrás de texto pequeno**. O topo das demais telas é chrome liso.
- **Ícones:** os de `assets/Icones/` (traço 24px, 1,75, `currentColor`). Nada de emoji na interface.
- **Selos:** os mesmos textos da Tesouraria: "Em dia", "Em dia · crédito R$ X", "Em conferência", "N em aberto", "Em acordo", "Quitado (provisório)".
- **Formatos:** valores sempre com R$ e centavos; meses como jan/26; datas como 20/01.
- **Acessibilidade:**
  - contraste de pelo menos 4,5:1 nos dois temas;
  - foco visível com o token `focus`;
  - campos com rótulo visível e erro dito em palavras (`aria-invalid`);
  - respeitar `prefers-reduced-motion`.

Referência pronta: `public/app.css` e `public/app.js` do código anexo.

## Etapa 2 · Clube em Movimento com a Agenda Preta

Na tela inicial, dentro da folha clara, acrescente a seção **Clube em Movimento**:

- Abas sublinhadas: **Agenda DF** e **Clubes**.
- Cada evento no formato **ItemAgenda**:
  - data em display;
  - título em até duas linhas, com link para a página do evento;
  - local e horário em legenda, e o preço;
  - botão secundário "Quero ir", que vira principal "Vou" e fica guardado no aparelho.
- Mostre 4 eventos e um botão "Ver os N eventos", mais o link para a Agenda Preta.

Os dados vêm da API pública da Agenda Preta, chamada **pelo servidor** do portal, com cache de 15 minutos. Se a Agenda Preta cair, sirva a última versão carregada.

- `GET https://agendapreta.heitorp.chatgpt.site/api/agenda?inicio=AAAA-MM-DD&fim=AAAA-MM-DD&pagina=N&limite=12&resumo=1`
  - Agenda DF: `&uf=DF`, de hoje até 30 dias, até 3 páginas.
  - Clubes: `&clubes=1`, de hoje até 60 dias, até 2 páginas.
  - Limites da API: no máximo 12 por página e períodos de até 62 dias. A resposta traz `eventos`, `total_eventos` e `tem_mais`.
- Campos usados: `id`, `nome`, `data_inicio`, `data_fim`, `hora_inicio`, `hora_fim`, `local`, `cidade`, `uf`, `categoria`, `organizador`, `preco`, `inscricao_url`, `fontes[].url`, `em_cartaz`.
- Link do evento: `https://agendapreta.heitorp.chatgpt.site/?evento={id}`. Aceite só links `https://`.

Referência pronta: `src/agenda.js` (cliente com cache) e `test/agenda.test.js`.

## Etapa 3 · Entrada pelo WorkOS, sem ChatGPT e sem Google

A especificação pede um fluxo único: e-mail, código por e-mail, sessão. Sem conta ChatGPT, sem login social e sem CPF como credencial.

1. **Pedir código.** O servidor só pede código ao WorkOS se o e-mail pertence a um associado ativo ou a alguém com papel na Diretoria. A resposta ao navegador é **a mesma** para qualquer e-mail.
   - `POST https://api.workos.com/user_management/magic_auth` com `{ "email": "..." }` e o cabeçalho `Authorization: Bearer WORKOS_API_KEY`.
2. **Confirmar código.**
   - `POST https://api.workos.com/user_management/authenticate` com `{ "client_id": WORKOS_CLIENT_ID, "client_secret": WORKOS_API_KEY, "grant_type": "urn:workos:oauth:grant-type:magic-auth:code", "code": "123456", "email": "..." }`.
   - Confira que o e-mail devolvido é o mesmo informado.
3. **Vínculo.** Só com correspondência única: e-mail em um único cadastro ativo. Se estiver em mais de um, a pessoa entra com acesso "em revisão" e não vê dados financeiros.
4. **Sessão.** Cookie HttpOnly, Secure e SameSite=Lax. No banco, guarde só o hash do token. Sair apaga a sessão.
5. **Limites:**
   - pedidos de código: 3 por e-mail a cada 10 minutos e 20 por IP;
   - tentativas de entrar: 5 por e-mail a cada 15 minutos e 30 por IP.
6. **Chaves.** `WORKOS_API_KEY` e `WORKOS_CLIENT_ID` em variáveis de ambiente secretas, nunca no código nem no navegador.
7. **Transição.** Depois que o WorkOS funcionar com a Diretoria e alguns associados, remova "Continuar com ChatGPT" e "Continuar com Google".

Confira os nomes exatos dos campos na documentação do WorkOS (User Management → Magic Auth). Referência pronta: as rotas `/api/auth/codigo`, `/api/auth/entrar`, `/api/auth/sair` e `/api/auth/sessao` em `src/app.js`, e os testes em `test/api.test.js`.

## Etapa 4 · Regras do razão (conferir, não reescrever)

Se o razão do portal divergir destas regras, ajuste e avise:
- Mensalidade de R$ 50, vencimento no dia 20. Adesão de R$ 55, com o mês de adesão isento.
- Pagamentos cobrem primeiro as competências mais antigas. A sobra vira crédito e aparece como "pago até {mês}".
- Pendência só existe depois da conciliação do período. Competência não conciliada é "em conferência", nunca dívida.
- Nov/2024 a abr/2025 (conta Avaas): "Quitado (provisório)" até os extratos chegarem.
- Pix com valor preenchido: R$ 50, 150, 300 e 600, mais o valor exato do que falta. Pix Automático é só recomendação, sem botão de adesão.

Referência pronta: `src/razao.js` e `test/razao.test.js`.

## Como entregar

Ao fim de cada etapa:
- liste o que mudou;
- diga o que testou e como;
- diga o que ficou pendente.

Não remova a entrada antiga antes de a nova estar funcionando.
