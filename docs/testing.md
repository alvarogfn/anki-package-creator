# Testes

> **Status atual:** **Vitest**, **@vitest/coverage-v8** e **@vitest/browser-playwright** estão
> instalados e configurados em [`vite.config.ts`](../vite.config.ts) (`browser.enabled: true` com
> Chromium headless e `coverage.provider: "v8"`). Scripts disponíveis: `npm test`,
> `npm run test:run` e `npm run test:coverage`. Ainda não há arquivos `*.spec.*` criados no
> repositório.

Compilado das diretrizes do [Frontend Testing Guide](https://www.chromatic.com/frontend-testing-guide)
do Chromatic e dos princípios do Testing Library. A ideia é equilibrar facilidade, manutenção e
cobertura sem transformar a suíte num fim em si mesma.

## O que testar

Frontend tem cinco coisas que importam, e nenhum tipo de teste cobre todas:

1. **Lógica** — as funções por trás da interface estão corretas?
2. **Render e comportamento** — o componente renderiza e reage à interação?
3. **Acessibilidade** — funciona com leitor de tela e só com teclado?
4. **Aparência** — está com a cara certa para determinadas props e estado?
5. **Fluxos do usuário** — ele completa tarefas críticas atravessando modais e seções?

Cada tipo de teste tem um ponto forte próprio. A estratégia é misturar, não escolher um único.

## Testes unitários

Funções puras, sem side effect, rodam rápido no Node com Vitest. São ótimos candidatos em
`src/lib/`:

- validação de schemas Zod ([`src/lib/schemas.ts`](../src/lib/schemas.ts));
- limpeza e formatação de HTML para o Anki (`cleanHtmlForAnki`, `formatAnkiHtml`);
- renderização de templates e deduplicação de tipos de nota (`templateRenderer.ts`, `storage.ts`);
- parsing de blocos MathJax, Typst e referências `[[media:...]]`.

Regra prática: **write tests, not too many, mostly integration**. Não vale cobrir cada detalhe
interno de uma função.

## Testes de componente

Testam um componente isolado, incluindo lógica, render no navegador e interação, sem subir a
aplicação inteira. Teste as variações que importam — estado padrão, vazio, erro, carregando — e
simule o que o usuário faz (clicar, digitar) antes de afirmar o resultado.

### Regras para utilities de teste

Princípios do Testing Library:

- Se o teste envolve renderização, ele lida com **nós do DOM**, não com instâncias de componente.
- Prefira `getByRole` / `getByText` / `getByLabelText` a testar estado interno.
- Use `user-event` em vez de disparar eventos sintéticos à mão.
- Evite medir CSS individual (`getComputedStyle`, cores, bordas, classes utilitárias) em specs de
  comportamento — a regra `anki-package-creator/no-computed-style` em
  [`oxlint.config.ts`](../oxlint.config.ts) bloqueia `getComputedStyle` automaticamente em
  `*.spec.*` e `*.test.*`.

## Acessibilidade

Combinação pragmática de automação e checagem manual:

1. Axe (ou equivalente) para pegar violações óbvias no DOM renderizado.
2. Testes de componente consultando a UI por papel (`role`) e usando teclado/`user-event`.
3. Revisão manual de foco, contraste (tema claro **e** escuro), atributos ARIA e modais
   (`@floating-ui/react`).

## Testes visuais

Componente e E2E provam que a UI _funciona_; ainda cabe a um humano (ou snapshot visual) confirmar
os pixels — especialmente nos temas claro e escuro, preview de cards e renderização de SVGs
MathJax/Typst.

## Testes end-to-end

Subir a aplicação inteira (após build) e validar fluxos críticos como:

- importar `.apkg`/`.colpkg` com tipos de nota;
- criar e editar um card com texto, fórmula e mídia;
- recarregar a página e confirmar persistência via IndexedDB (`localforage`);
- exportar `.apkg` e validar o pacote gerado.

Custo alto, confiança alta: limite aos fluxos que realmente sustentam o produto.

## Análise estática

Lint, typecheck e formatação rodam antes dos testes e pegam erros óbvios rapidamente:

```bash
npm run fmt:check
npm run lint
npm run typecheck
npm run build
```

## Ordem e CI

O pipeline em [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) executa essa verificação em
PRs e pushes para `main`:

1. **Análise estática** — `fmt:check`, `lint`, `typecheck`, `build`.
2. **Unitários e de componente** — feedback mais rápido.
3. **Acessibilidade** — foco, papéis e contraste.
4. **Visual / E2E** — fluxos críticos e aparência final.

## Recursos

- [Frontend Testing Guide — Chromatic](https://www.chromatic.com/frontend-testing-guide)
- [Testing Library — princípios](https://testing-library.com/docs/guiding-principles)
- [Common testing mistakes — Testing Library](https://testing-library.com/docs/testing-library-mistakes)
- [Write tests. Not too many. Mostly integration.](https://kentcdodds.com/blog/write-tests)
