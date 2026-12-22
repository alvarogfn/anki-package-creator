# Estilização

## Unidade de medidas

Prefira **`rem`** para espaçamentos, raios e tipografia: com `font-size: 100%` na raiz (`16px` no
padrão do navegador), `1rem = 16px` — `14px` se escreve `0.875rem`.

O **UnoCSS** é o motor de estilos principal ([`uno.config.ts`](../uno.config.ts)), complementado
por [`src/index.css`](../src/index.css) para variáveis de fonte, estilos base, tema escuro e
regras do preview de cards (`.card-preview-content`).

> Nota: este projeto **não** usa postprocess `pxtorem` nem `src/themes/theme.ts`.

## Escopo do `presetWind4`

O [`uno.config.ts`](../uno.config.ts) utiliza:

- `presetWind4()` (não `@unocss/preset-mini`);
- `transformerDirectives()`;
- `transformerVariantGroup()`.

Não há `@unocss/preset-icons` nem `@iconify/json` configurados hoje — ícones são SVGs inline
simples usando `currentColor`.

## Shortcuts em `uno.config.ts`

Os shortcuts atualmente definidos em [`uno.config.ts`](../uno.config.ts) são:

- `btn-primary`: botão principal escuro (`stone-900`).
- `btn-secondary`: botão secundário claro com borda (`stone-300`).
- `btn-danger`: botão destrutivo (`red-50` / `red-800`).
- `toolbar-chip`: botão compacto da barra de ferramentas do editor.

Para novos padrões semânticos e variantes complexas, prefira encapsular em um componente React em
`src/components/` em vez de multiplicar shortcuts.

## Paleta e tema escuro

Hoje a paleta base usa a escala neutra `stone-*` (com destaque `amber-*` e erro `red-*`) do
`presetWind4`, além de regras de tema claro/escuro em [`src/index.css`](../src/index.css)
(alternadas por [`ThemeToggle.tsx`](../src/components/ThemeToggle.tsx)).

Ao criar ou editar UI, verifique sempre o contraste tanto no **tema claro** quanto no **tema
escuro**.

## Evite valores arbitrários desnecessários

```tsx
// ✗ hexadecimal direto ou valor arbitrário sem necessidade
className = "bg-[#1b2025] text-[#bec7d3] p-[18px] rounded-[12px]";

// ✓ escala do presetWind4
className = "bg-stone-900 text-stone-200 p-4 rounded-xl border border-stone-700";
```

Se um valor específico for realmente necessário e se repetir, promova para variável CSS em
[`src/index.css`](../src/index.css) ou para o tema em [`uno.config.ts`](../uno.config.ts).

## HTML exportado para o Anki (`.apkg`)

Classes do UnoCSS **não existem** dentro do Anki. O HTML gerado para exportação deve conter apenas
marcação semântica limpa (`<b>`, `<em>`, `<span style="color: ...; background-color: ...">`, SVGs
e referências de mídia), sem classes utilitárias nem estilos de layout do editor.

## Sanitização de exports do Google Stitch

Ao traduzir designs ou snippets do Google Stitch para o projeto:

1. **Prefira a escala do `presetWind4` e `rem`**: converta `px` arbitrários (`valor_px / 16`) e
   alinhe ao utilitário mais próximo.
2. **Consolide cores**: mapeie hexadecimais próximos para a paleta `stone`/`amber`/`red` já usada
   no projeto, garantindo suporte a tema claro e escuro.
3. **Encapsule padrões repetidos**: se um conjunto de classes define um padrão de UI reutilizável,
   extraia para componente em `src/components/`.

## Tipografia

As variáveis tipográficas ficam em [`src/index.css`](../src/index.css):

- `--font-sans`: **Plus Jakarta Sans** (com fallback para fontes de sistema);
- `--font-mono`: **JetBrains Mono** (usada em `code`, `pre`, editores de fórmula/código e previews
  de HTML/CSS/Typst).

## Classes dinâmicas

Nunca monte nomes de classes UnoCSS dinamicamente (ex.: `` `bg-${color}` ``): o scanner estático
exige strings completas no código. Use mapas tipados com valores completos:

```ts
export const BADGE_CLASSES = {
  error: "bg-red-50 text-red-800 border-red-200",
  neutral: "bg-stone-100 text-stone-700 border-stone-200",
} as const;
```

## Variantes em primitivos (`cva` / `cx`)

O projeto **não** tem `cva` nem `classnames` instalados hoje. Variantes simples usam mapas tipados
ou concatenação explícita de strings; se `cva` for adicionado no futuro, `styles.ts` ao lado do
componente pode centralizar `base`, `variants` e `compoundVariants`.

## Responsividade

Variantes responsivas seguem o padrão do `presetWind4` (`sm:`, `md:`, `lg:`). A ordem das classes
no atributo não define precedência — ao sobrescrever uma propriedade em outro breakpoint, aplique a
mesma propriedade com o prefixo correspondente (ex.: `text-stone-700 md:text-stone-900`).
