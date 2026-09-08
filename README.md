# Fluirê

Aplicação React web/PWA com Vite. O frontend consome a API Flask; esta revisão mantém os endpoints e os formatos das requisições existentes.

## Desenvolvimento

```sh
npm install
npm run dev
```

Abra http://localhost:5173. As alterações aparecem automaticamente durante o desenvolvimento. `VITE_API_URL` configura a API; sem essa variável, o endereço utilizado é `http://127.0.0.1:5000`.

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

## Consultor de Pilates (demonstração)

O botão do consultor aparece nas telas internas, exceto em `/frequencia` e `/frequencia/:aulaId`. Em Alunos, ele compartilha um grupo de ações flutuantes com o cadastro, com espaço reservado no fim da página.

A demonstração permite escolher sugestões, escrever, enviar e recomeçar a conversa. As respostas são exemplos locais identificados no modal. Não há requisições para IA, armazenamento no navegador ou persistência no servidor. O rascunho e o histórico ficam em memória durante a sessão, inclusive ao navegar; são apagados ao recarregar a página ou trocar de usuário.

Para integrar o backend, substituir o manipulador demonstrativo em `ConsultorProvider` pelo serviço real e fornecer os estados de envio/erro. `ConsultorModal` recebe `mensagens` (id, autor: usuario/consultor, texto), `onEnviar(texto)`, `enviando` e `erro`; o transporte fica fora do componente. A propriedade `demonstracao` só deve ser removida quando as respostas vierem da integração real. Nenhum endpoint foi definido nesta etapa.

## Refinamento visual e versão preservada

Antes do refinamento visual, o frontend revisado e o consultor demonstrativo foram salvos no commit `9ed65e4`, identificado pela tag local `marco-antes-refinamento-visual-2026-09-08`. Esse é o marco para retornar ao design anterior. Ele preserva o código versionado; não é um backup do banco de dados. O arquivo `artifacts/fluire-marco-antes-refinamento-visual.zip` contém uma cópia desse código.

O refinamento mantém a paleta, as telas e os fluxos existentes. Os ajustes incluem contraste dos textos e estados, superfícies mais definidas, campos e rodapés de formulário consistentes, navegação voltada à gestão do estúdio e dashboard mais compacto. No celular, os indicadores usam duas colunas; em telas grandes, o gráfico e as aulas do dia aparecem lado a lado. Os atalhos e as barras do dashboard também podem ser acionados pelo teclado.

Com o Vite na porta 5173, `node scripts/capturar-design.mjs depois` registra as telas com dados simulados em `artifacts/refinamento_depois_validado/`. A opção `antes` serve para capturar o app enquanto o marco anterior estiver em execução. As capturas desta revisão estão em `artifacts/refinamento_antes_validado/` e `artifacts/refinamento_depois_validado/`; o script verifica o carregamento das fontes antes de registrar a imagem e não faz chamadas à API real.

## Próxima etapa: integração com Flask/Supabase

- Confirmar a identidade e a data dos registros de frequência. O fluxo existente usa um registro por aluno/aula e realiza várias gravações independentes; falhas parciais e repetição após erro precisam ser conciliadas com o contrato do backend.
- Confirmar respostas de criação de aula, IDs e sincronização de associações. O frontend agora informa falhas em vez de confirmar silenciosamente uma gravação incompleta; uma criação com ID conhecido é reaproveitada na nova tentativa.
- Revisar fontes dos indicadores e do histórico: atualmente são calculados a partir de listagens e alguns carregamentos secundários ainda usam listas vazias como fallback. Diferenciar dados indisponíveis de valores zero depende da revisão desses fluxos.
- Validar login, recuperação de senha e exclusão de conta com o servidor real. Os testes desta etapa comprovam a interface com respostas simuladas, sem afirmar compatibilidade dos endpoints.
