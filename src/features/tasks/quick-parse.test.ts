import { describe, expect, it } from "vitest";

import { parseQuickText } from "@/features/tasks/quick-parse";

// Quarta-feira.
const today = "2026-12-02";

describe("parseQuickText", () => {
    it("começa sem prazo (Sem pressa), prioridade média e sem dica de categoria", () => {
        expect(parseQuickText("comprar pão", today)).toEqual({
            title: "Comprar pão",
            dueDate: "",
            planToday: false,
            priority: "medium",
            categoryHint: "",
            matched: [],
        });
    });

    it("entende palavras acentuadas e tira prazo e prioridade do título", () => {
        const result = parseQuickText("Reunião com cliente amanhã crítico", today);

        expect(result.dueDate).toBe("2026-12-03");
        expect(result.priority).toBe("critical");
        expect(result.categoryHint).toBe("trabalho");
        expect(result.title).toBe("Reunião com cliente");
        expect(result.matched).toEqual(["amanhã", "crítico"]);
    });

    it("sexta é a próxima sexta, e numa sexta é a da semana seguinte", () => {
        expect(parseQuickText("pagar boleto sexta", today).dueDate).toBe("2026-12-04");
        expect(
            parseQuickText("pagar boleto sexta", "2026-12-04").dueDate,
        ).toBe("2026-12-11");
    });

    it("algum dia deixa sem data, mesmo com outra palavra de prazo", () => {
        expect(parseQuickText("ler livro algum dia amanhã", today).dueDate).toBe("");
        expect(parseQuickText("ler livro algum dia hoje", today).planToday).toBe(false);
    });

    it("hoje é intenção para o plano, sem prazo; amanhã é prazo", () => {
        const result = parseQuickText("ligar para o banco hoje", today);

        expect(result).toMatchObject({ dueDate: "", planToday: true, title: "Ligar para o banco" });
        expect(parseQuickText("ligar hoje ou amanhã", today)).toMatchObject({
            dueDate: "2026-12-03",
            planToday: false,
        });
    });

    it("amanhã vira o mês e o ano", () => {
        expect(parseQuickText("ligar amanhã", "2026-12-31").dueDate).toBe("2027-01-01");
    });

    it("não confunde pedaço de palavra com palavra-chave", () => {
        expect(parseQuickText("Festa sexta-feira", today).dueDate).toBe("");
        const result = parseQuickText("Sextante e hojerizado", today);

        expect(result).toMatchObject({ dueDate: "", planToday: false });
        expect(result.title).toBe("Sextante e hojerizado");
    });

    it("remove o conector que sobra no fim e mantém o texto se só havia palavras-chave", () => {
        expect(parseQuickText("pagar a conta de amanhã", today).title).toBe("Pagar a conta");
        expect(parseQuickText("urgente", today).title).toBe("urgente");
    });
});
