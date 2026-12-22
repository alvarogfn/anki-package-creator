import { defineRule } from "@oxlint/plugins";

const GLOBAL_STYLE_HOSTS = new Set(["window", "globalThis", "global", "self", "defaultView"]);

function unwrapChain(node) {
  return node?.type === "ChainExpression" ? node.expression : node;
}

function getMemberPropertyName(memberNode) {
  if (!memberNode || memberNode.type !== "MemberExpression") return null;
  if (!memberNode.computed && memberNode.property.type === "Identifier") {
    return memberNode.property.name;
  }
  if (memberNode.computed && memberNode.property.type === "Literal") {
    return String(memberNode.property.value);
  }
  return null;
}

function isGetComputedStyleCallee(calleeNode) {
  const callee = unwrapChain(calleeNode);
  if (!callee) return false;

  if (callee.type === "Identifier" && callee.name === "getComputedStyle") return true;

  if (callee.type === "MemberExpression" && getMemberPropertyName(callee) === "getComputedStyle") {
    return true;
  }

  if (callee.type === "SequenceExpression" && callee.expressions.length > 0) {
    return isGetComputedStyleCallee(callee.expressions[callee.expressions.length - 1]);
  }

  return false;
}

export const noComputedStyleRule = defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (isGetComputedStyleCallee(node.callee)) {
          context.report({ messageId: "noComputedStyle", node });
        }
      },

      MemberExpression(node) {
        if (getMemberPropertyName(node) !== "getComputedStyle") return;

        const parent = node.parent?.type === "ChainExpression" ? node.parent.parent : node.parent;
        const target = node.parent?.type === "ChainExpression" ? node.parent : node;
        if (parent?.type === "CallExpression" && parent.callee === target) return;

        const object = unwrapChain(node.object);
        const hostName =
          object?.type === "Identifier"
            ? object.name
            : object?.type === "MemberExpression"
              ? getMemberPropertyName(object)
              : null;

        if (hostName && GLOBAL_STYLE_HOSTS.has(hostName)) {
          context.report({ messageId: "noComputedStyle", node });
        }
      },

      VariableDeclarator(node) {
        if (node.id?.type !== "ObjectPattern" || !node.init) return;

        const init = unwrapChain(node.init);
        const hostName =
          init?.type === "Identifier"
            ? init.name
            : init?.type === "MemberExpression"
              ? getMemberPropertyName(init)
              : null;

        if (!hostName || !GLOBAL_STYLE_HOSTS.has(hostName)) return;

        for (const property of node.id.properties) {
          if (
            property.type === "Property" &&
            !property.computed &&
            property.key.type === "Identifier" &&
            property.key.name === "getComputedStyle"
          ) {
            context.report({ messageId: "noComputedStyle", node: property });
          }
        }
      },
    };
  },

  meta: {
    docs: {
      description:
        "Proíbe getComputedStyle em testes para evitar asserções acopladas ao CSS gerado.",
    },
    messages: {
      noComputedStyle:
        "Não use 'getComputedStyle' em testes para verificar CSS gerado. Para regressão visual/estilos, use snapshots visuais quando configurados. Caso contrário, teste apenas comportamento, acessibilidade (roles/ARIA) e estado visível da UI.",
    },
    schema: [],
    type: "problem",
  },
});
