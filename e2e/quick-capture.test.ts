import { expect, test } from "@playwright/test";

import { E2E_TITLE_PREFIX, newTaskDialog, statusToast } from "./fixtures";

test.describe("captura rápida", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/today");
    // Sem hidratar, o clique no botão não faz nada.
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Nova tarefa" }).click();
  });

  test("interpreta texto livre e cria a tarefa com o título limpo", async ({
    page,
  }) => {
    const dialog = newTaskDialog(page);
    const id = Date.now().toString(36);
    // Com o prefixo [e2e], a limpeza do fim da suíte apaga a tarefa criada.
    await dialog
      .getByLabel("Título")
      .fill(`${E2E_TITLE_PREFIX} Revisar proposta da POC urgente hoje ${id}`);

    const cleanTitle = `${E2E_TITLE_PREFIX} Revisar proposta da POC ${id}`;
    await expect(dialog.getByRole("button", { name: "Prioridade: Alta" })).toBeVisible();
    // "hoje" é intenção: entra direto no Plano do dia, sem prazo.
    await expect(dialog.getByRole("button", { name: "Quando: Hoje" })).toBeVisible();
    await expect(dialog).toContainText(`Fica como “${cleanTitle}”`);

    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    await expect(statusToast(page, "Tarefa criada")).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Plano do dia, em ordem" })
        .getByRole("heading", { name: cleanTitle, exact: true }),
    ).toBeVisible();
  });

  test("palavras acentuadas de prazo também valem", async ({ page }) => {
    const dialog = newTaskDialog(page);
    await dialog.getByLabel("Título").fill("Enviar relatório amanhã");

    await expect(dialog.getByRole("button", { name: "Quando: Prazo amanhã" })).toBeVisible();
    await expect(dialog).toContainText("Fica como “Enviar relatório”");
  });

  test("a escolha manual vence o texto digitado depois", async ({ page }) => {
    const dialog = newTaskDialog(page);
    const title = dialog.getByLabel("Título");
    await title.fill("Pagar boleto urgente");

    await dialog.getByRole("button", { name: "Prioridade: Alta" }).click();
    await dialog.getByRole("option", { name: "Baixa" }).click();
    await title.pressSequentially(" crítico");

    await expect(dialog.getByRole("button", { name: "Prioridade: Baixa" })).toBeVisible();
  });
});
