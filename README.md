# Fluire

Aplicação React web/PWA com Vite. O frontend consome a API Flask; esta revisão mantém os endpoints e os formatos das requisições existentes.

## Desenvolvimento

```sh
npm install
npm run dev
```

Abra http://localhost:5173. As alterações aparecem automaticamente durante o desenvolvimento. Ao executar `npm run dev`, o Vite carrega `.env.development`, que define `VITE_API_URL=http://127.0.0.1:5000`. Mantenha o backend Flask rodando localmente na porta 5000; se ele estiver desligado, as chamadas falham sem redirecionar para a produção.

Se mudar a porta do backend, ajuste `.env.development` (ou use `.env.development.local` para uma configuração pessoal). Reinicie `npm run dev` após alterar arquivos `.env`. O build de produção (`npm run build`) não carrega `.env.development` e continua usando a URL configurada para produção.

## Publicação na Vercel

Importe o repositório `CaioRen4to/Fluire` em https://vercel.com/new. Use a raiz do repositório, framework **Vite**, comando de build `npm run build` e saída `dist`.

Antes do deploy, defina `VITE_API_URL=https://backendfluireteste.vercel.app` na Vercel, sem `/login` ou outro endpoint no final. O cliente Axios normaliza URLs temporárias do projeto para esse domínio estável, evitando o redirecionamento de autenticação que bloqueia o preflight CORS. Alterar a variável exige um novo deploy.

O arquivo `vercel.json` configura o build e encaminha as rotas do React para `index.html`, permitindo abrir ou atualizar diretamente páginas como `/alunos` e `/dashboard`.

## Validação do frontend

```sh
npm run lint
npm run build
npm test
```

Os testes Playwright usam o Microsoft Edge instalado (`channel: msedge`) e iniciam o Vite se necessário. Todas as chamadas da aplicação à API são interceptadas, inclusive gravações; nenhum dado real é alterado. As fontes e os ícones do Google precisam de acesso à rede para a validação visual.

A cobertura inclui cadastro pelo rodapé externo do formulário, ação única de cadastro, bloqueio de envios repetidos, preservação de campos após falha, carregamento e nova tentativa, filtros, navegação nos detalhes, transição do menu entre celular e desktop, foco/Escape, confirmação de exclusão, marcações de frequência e acesso ao último aluno da lista.

As telas são verificadas com textos longos em 320, 375, 390, 599, 600, 601, 768, 899, 900, 901 e 1440 px. Os modais também são verificados em telas baixas e paisagem. Isso é validação em navegador; teclado virtual e áreas seguras de aparelhos físicos ainda precisam de conferência em Android/iOS.

### Comparação visual opcional

Com a versão anterior servida na porta 5174 e a versão atual na 5173, execute no PowerShell:

```powershell
$env:CAPTURE_VISUAL = '1'
npm test -- --grep 'capturas para'
Remove-Item Env:CAPTURE_VISUAL
```

As capturas de Alunos, detalhes da aula, dashboard e modal ficam em `artifacts/`, ignorado pelo Git. `test-results/` contém capturas e traces de testes que falharem; esses arquivos servem para diagnóstico, não como evidência de aprovação.

## Reagendamento do aluno (interface pública)

Abra `/reagendar/demo` para conferir a tela com dados fictícios. Ela funciona sem login, sem menu administrativo e sem chamadas à API. A prévia inclui a aula atual, 14 datas, horários com vagas, aulas lotadas desativadas, dias sem vagas, revisão da troca e resultado simulado. A seleção permanece apenas em memória; nenhuma aula real é alterada.

As rotas `/reagendar` e `/reagendar/:token` também são públicas. Sem link, a tela orienta a abrir a mensagem do WhatsApp. Tokens diferentes de `demo` exibem indisponibilidade até a integração; não são considerados válidos pelo frontend. Não há atalho para esta tela na navegação administrativa.

O backend deve resolver o token exclusivo para o aluno e a aula original, retornar datas e vagas elegíveis e confirmar a troca de forma atômica, revalidando disponibilidade, validade e uso do link. A interface está em `src/screens/ReagendamentoAluno/ReagendamentoAlunoScreen.jsx`; o formato dos dados de demonstração está em `reagendamentoDemo.js`. Os horários são `HH:mm`, as datas são `YYYY-MM-DD` e cada opção inclui `id`, `nome`, `professorNome` e `vagasDisponiveis`.

Ao integrar, substituir a fonte demonstrativa e a confirmação local por um serviço público independente de `src/services/api.js`, cujos interceptores usam a sessão administrativa e redirecionam erros 401 para o login. Exibir o resultado somente depois da confirmação do servidor e tratar link inválido/expirado, falha de consulta e vaga ocupada durante a escolha. A automação do WhatsApp e a associação do link ao telefone ficam no backend.

## Consultor de Pilates (interface)

O botão do consultor aparece nas telas internas, exceto em `/frequencia` e `/frequencia/:aulaId`. Em Alunos, ele compartilha um grupo de ações flutuantes com o cadastro, com espaço reservado no fim da página.

A interface mantém apenas o espaço da conversa e o campo de mensagem, com as cores compartilhadas do sistema. Não há sugestões nem respostas automáticas; o envio permanece desativado até a integração. O rascunho fica em memória durante a sessão, inclusive ao navegar, e é apagado ao recarregar a página ou trocar de usuário. Não há requisições para IA nem persistência no servidor.

Para integrar o backend, conectar o serviço real em `ConsultorProvider` e fornecer os estados de envio/erro. `ConsultorModal` recebe `mensagens` (id, autor: usuario/consultor, texto), `onEnviar(texto)`, `enviando` e `erro`; o transporte fica fora do componente. Nenhum endpoint foi definido nesta etapa.

## Refinamento visual e versão preservada

Antes do refinamento visual, o frontend revisado e o consultor demonstrativo foram salvos no commit `9ed65e4`, identificado pela tag local `marco-antes-refinamento-visual-2026-09-08`. Esse é o marco para retornar ao design anterior. Ele preserva o código versionado; não é um backup do banco de dados. O arquivo `artifacts/fluire-marco-antes-refinamento-visual.zip` contém uma cópia desse código.

O refinamento mantém a paleta, as telas e os fluxos existentes. Os ajustes incluem contraste dos textos e estados, superfícies mais definidas, campos e rodapés de formulário consistentes, navegação voltada à gestão do estúdio e dashboard mais compacto. No celular, os indicadores usam duas colunas; em telas grandes, o gráfico e as aulas do dia aparecem lado a lado. Os atalhos e as barras do dashboard também podem ser acionados pelo teclado.

Com o Vite na porta 5173, `node scripts/capturar-design.mjs depois` registra as telas com dados simulados em `artifacts/refinamento_depois_validado/`. A opção `antes` serve para capturar o app enquanto o marco anterior estiver em execução. As capturas desta revisão estão em `artifacts/refinamento_antes_validado/` e `artifacts/refinamento_depois_validado/`; o script verifica o carregamento das fontes antes de registrar a imagem e não faz chamadas à API real.

## Próxima etapa: integração com Flask/Supabase

- Confirmar a identidade e a data dos registros de frequência. O fluxo existente usa um registro por aluno/aula e realiza várias gravações independentes; falhas parciais e repetição após erro precisam ser conciliadas com o contrato do backend.
- Confirmar respostas de criação de aula, IDs e sincronização de associações. O frontend agora informa falhas em vez de confirmar silenciosamente uma gravação incompleta; uma criação com ID conhecido é reaproveitada na nova tentativa.
- Revisar fontes dos indicadores e do histórico: atualmente são calculados a partir de listagens e alguns carregamentos secundários ainda usam listas vazias como fallback. Diferenciar dados indisponíveis de valores zero depende da revisão desses fluxos.
- Validar login, recuperação de senha e exclusão de conta com o servidor real. Os testes desta etapa comprovam a interface com respostas simuladas, sem afirmar compatibilidade dos endpoints.
