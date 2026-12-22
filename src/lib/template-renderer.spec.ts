import { describe, expect, it } from "vitest";

import { renderAnkiTemplate } from "lib/template-renderer";

describe("renderAnkiTemplate", () => {
  it("replaces field placeholders with provided values", () => {
    const output = renderAnkiTemplate("<div>{{Front}}</div>", {
      Back: "Brasília",
      Front: "Capital do Brasil?",
    });

    expect(output).toBe("<div>Capital do Brasil?</div>");
  });

  it("injects FrontSide when rendering answer template", () => {
    const output = renderAnkiTemplate(
      "{{FrontSide}}<hr>{{Back}}",
      { Back: "Brasília", Front: "Capital do Brasil?" },
      "<div>Capital do Brasil?</div>",
    );

    expect(output).toBe("<div>Capital do Brasil?</div><hr>Brasília");
  });

  it("evaluates conditional sections based on field presence", () => {
    const template = "{{Front}}{{#Hint}}<span>{{Hint}}</span>{{/Hint}}";

    expect(renderAnkiTemplate(template, { Front: "Q", Hint: "" })).toBe("Q");
    expect(renderAnkiTemplate(template, { Front: "Q", Hint: "Dica" })).toBe("Q<span>Dica</span>");
  });
});
