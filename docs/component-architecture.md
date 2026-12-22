# Arquitetura de componentes

## Separação por responsabilidade

Um módulo de UI saudável separa quatro preocupações:

- **Comportamento e composição**: o componente monta a árvore, aplica props nativas e expõe callbacks.
- **Aparência**: classes, variantes e estados ficam concentrados fora do JSX condicional (em constantes nomeadas ou módulo `styles.ts` dedicado quando o componente cresce).
- **Contrato**: tipos públicos ficam nomeados (`interface <ComponentName>Props`) e exportados pelo arquivo principal ou `types.ts` quando houver tipos auxiliares demais.
- **Verificação**: quando houver suíte de testes configurada neste repositório, testes de comportamento ficam ao lado do componente e testes de helpers ao lado do helper.

Quando um arquivo passa a acumular classes longas, tipos auxiliares e lógica de renderização, quebre-o mantendo nomes previsíveis (`types.ts`, `styles.ts`, `<Componente>.tsx`). O arquivo principal deve continuar legível como um orquestrador: recebe props, resolve estilos, compõe filhos e devolve um elemento.

## Variáveis semânticas, não casos concretos

O componente deve oferecer um número pequeno de eixos semânticos: aparência, tamanho, estado e composição. Cada eixo é uma prop tipada, com valores fechados (union types) quando o conjunto é conhecido.

Evite transformar o componente em um roteador de casos concretos. Se o consumidor precisa de outra estrutura HTML, ele deve informar essa estrutura por composição ou slot; o componente não deve adivinhar qual elemento renderizar com base em props específicas de navegação ou contexto.

## Composição polimórfica

Para componentes que podem renderizar diferentes elementos (ex.: um botão que também vira link), prefira um slot de renderização quando a necessidade real aparecer:

- uma função `(props) => elemento`, ou
- um elemento React já instanciado.

O contrato esperado de um helper de slot é:

- concatenar `className`;
- mesclar `style` em shallow;
- compor handlers de evento em ordem documentada (filho -> host);
- compor refs;
- impedir que props exclusivas do elemento padrão (ex.: `disabled`, `type` de `<button>`) vazem para o elemento injetado.

> Nota: este repositório ainda **não** possui um helper `renderSlot` implementado em `src/lib/`. Só crie essa abstração quando um componente realmente precisar de polimorfismo.

## Helpers são açúcar sintático

Helpers de baixo nível devem ser genéricos e previsíveis. Um mapa nomeado de classes existe para legibilidade; não deve carregar regras de domínio.

Antes de criar um helper em `src/lib/`, verifique se ele:

1. remove repetição real;
2. melhora a leitura da chamada;
3. mantém a tipagem sem casts;
4. não esconde comportamento relevante.

Exemplos de helpers que **podem** ser criados sob demanda (ainda não existem neste projeto):

- `classes`: função identidade tipada para agrupar mapas de classes mantendo chaves literais.
- `renderSlot`: resolve elemento final de um slot polimórfico.
- `toAriaKeyShortcuts`: converte texto visível de atalho (ex.: `Ctrl+S`) para o formato `aria-keyshortcuts` (`Control+S`).

## Variantes e estilos

O projeto usa **UnoCSS** e **não** tem o pacote `cva` instalado hoje. Mantenha variantes definidas em um único lugar, fora do JSX:

```ts
export type ButtonVariant = "destructive" | "primary" | "secondary";
export type ButtonSize = "medium" | "small";

export const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  destructive: "bg-red-600 text-white hover:bg-red-700",
  primary: "bg-amber-600 text-white hover:bg-amber-700",
  secondary: "border border-stone-300 bg-white hover:bg-stone-50",
};
```

Se `cva` for adicionado no futuro, variantes e `compoundVariants` podem migrar para `styles.ts` ao lado do componente, usando `cx` do mesmo pacote para concatenação simples (sem misturar com outros helpers de classe).

Ao adaptar um desenho externo:

1. compare o código real de referência, não apenas a imagem;
2. traduza valores para a escala de cores/espaçamento do projeto (incluindo tema escuro);
3. verifique estados além do padrão: desabilitado, foco, hover e active;
4. confirme que utilitários conflitantes não competem entre si;
5. valide visualmente o valor renderizado no navegador.

## Testes

Ainda **não** há test runner configurado neste repositório. Quando uma suíte for adicionada, siga os princípios:

- teste componentes por papéis, nomes acessíveis, atributos, navegação e interação;
- teste helpers puros em `src/lib/` com tabelas de casos;
- não dependa de nomes internos de classes nem de funções privadas;
- ao mover uma regra de negócio para um helper, mova o teste correspondente junto.

## Documentação e evolução

Documentação de componente deve descrever o contrato, não a implementação:

- quais props existem e o que cada uma muda;
- como compor o componente em casos especiais;
- o que permanece estável quando novos casos surgem;
- onde ficam estilos, tipos e utilitários relacionados.

Ao alterar um contrato visual ou estrutural, atualize a documentação no mesmo commit da mudança.
