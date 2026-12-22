# Comentários no código

## Regra geral

Código deve ser legível pela própria estrutura, nomes de funções, tipos e componentes. **É proibido
adicionar comentários narrativos explicando o que o código faz, como uma página é organizada ou o
que cada rota renderiza.**

Se um trecho precisa de explicação em prosa para ser entendido, extraia uma função pura ou
componente com nome descritivo em vez de escrever um comentário.

## Quando JSDoc/TSDoc é permitido

Documentação JSDoc (`/** ... */`) é restrita a **APIs públicas e utilitários reutilizáveis**
(`src/lib/*`, e futuros `src/hooks/*`) quando o contrato exigir especificação de unidades, limites
ou exceções que não ficam evidentes apenas pela assinatura TypeScript:

```ts
// ✓ permitido: contrato de utilitário reutilizável com @param, @returns e @throws
/**
 * Remove tags de layout do editor e preserva apenas marcação compatível com o Anki.
 * @param html HTML bruto serializado pelo Lexical.
 * @param options Flags de pós-processamento (ex.: formatação legível para Source Code).
 * @returns HTML limpo pronto para exportação no pacote `.apkg`.
 * @throws {Error} Quando o HTML contém estrutura inválida para o parser configurado.
 */
export function cleanHtmlForAnki(html: string, options?: CleanHtmlOptions): string {
  // ...
}
```

Regras para JSDoc permitido:

- Descrever **contrato** (entradas, saídas, invariantes e erros), nunca o passo a passo interno da
  implementação.
- Sempre usar tags estruturadas (`@param`, `@returns`, `@throws`) quando houver parâmetros, retorno
  não trivial ou exceções.
- Atualizar ou remover o JSDoc no mesmo commit sempre que a assinatura mudar.

## Padrões proibidos

### 1. Resumos de arquivo, rotas ou módulos

Nunca adicione blocos de comentário no topo de arquivos ([`src/router.tsx`](../src/router.tsx),
páginas, componentes ou módulos em `src/lib/`) resumindo o que o arquivo contém ou listando rotas. O
próprio código já declara essa estrutura e comentários desse tipo ficam desatualizados
silenciosamente.

```tsx
// ✗ proibido: narra o que o router já declara
/**
 * `/` é o editor principal de cards; `/about` apresenta informações do projeto,
 * ambos dentro do layout compartilhado.
 */
export const router = createBrowserRouter([
  // ...
]);
```

### 2. Descrição de layout, grid ou comportamento de UI

Nunca documente colunas, breakpoints, componentes usados ou fluxos visuais em comentários. Também
nunca cole comentários gerais da página acima de handlers.

```tsx
// ✗ proibido: descreve layout/UI e está acoplado ao símbolo errado
/**
 * Tela principal do editor.
 *
 * Divide a barra lateral em cards (em cima) e biblioteca de mídias (embaixo),
 * e mostra o preview logo abaixo de cada campo.
 */
function handleExportPackage(): Promise<void> {
  // ...
}
```

### 3. Narração de implementação e comentários óbvios

```ts
// ✗ proibido
// Deduplica os tipos de nota antes de salvar
const uniqueNoteTypes = deduplicateNoteTypes(noteTypes);

// Incrementa o contador de cards selecionados
setCount((prev) => prev + 1);
```

### 4. Código comentado

Nunca mantenha blocos de código comentados no repositório. O histórico do Git preserva versões
anteriores.

## Substitutos corretos

| Necessidade                                     | O que fazer no lugar do comentário                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| Explicar o que um bloco de JSX faz              | Extrair para um componente nomeado (`CardListPane`, `MediaLibraryPane`).    |
| Explicar uma condição ou cálculo complexo       | Extrair para função pura em `src/lib/` ou constante nomeada.                |
| Documentar comportamento esperado e edge cases  | Escrever casos de teste descritivos (`*.spec.ts` / `*.spec.tsx`), se ativo. |
| Documentar contrato de utilitário compartilhado | Usar JSDoc conciso com `@param`, `@returns` e `@throws`.                    |
