import { expect, test } from "@playwright/test";

import {
  expectToast,
  fillNewTask,
  newTaskDialog,
  taskCard,
  todayKey,
  uniqueTitle,
} from "./fixtures";

test.describe("sem pressa", () => {
  test("tarefa sem prazo fica em Sem pressa, fora de Hoje, e ganha data depois", async ({
    page,
  }) => {
    const title = uniqueTitle("Organizar fotos");

    await page.goto("/later");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title });
    // Sem pressa é o padrão: prazo só quando a pessoa pede.
    await expect(
      dialog.getByRole("button", { name: "Quando: Sem pressa" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    await expectToast(page, "Tarefa criada");
    await expect(taskCard(page, title)).toBeVisible();
    await expect(
      taskCard(page, title).getByRole("button", { name: "Alterar prazo" }),
    ).toHaveText("Sem pressa");

    await page.goto("/today");
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0);

    // Dar uma data tira a tarefa de Sem pressa; o botão a devolve.
    await page.goto("/later");
    const card = taskCard(page, title);
    await card.getByRole("button", { name: "Alterar prazo" }).click();
    await card.getByRole("textbox", { name: "Prazo" }).fill(todayKey(30));
    await card.getByRole("button", { name: "Salvar" }).click();
    await expectToast(page, "Tarefa atualizada");
    await page.reload();
    await expect(taskCard(page, title)).toHaveCount(0);

    await page.goto("/today");
    const dated = taskCard(page, title);
    await dated.getByRole("button", { name: "Alterar prazo" }).click();
    await dated.getByRole("button", { name: "Sem pressa" }).click();
    await expectToast(page, "Tarefa atualizada");

    await page.goto("/later");
    await expect(taskCard(page, title)).toBeVisible();
  });

  test("captura rápida entende 'algum dia'", async ({ page }) => {
    await page.goto("/today");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await dialog.getByLabel("Título").fill("Estudar embeddings algum dia");

    await expect(
      dialog.getByRole("button", { name: "Quando: Sem pressa" }),
    ).toBeVisible();
    await expect(dialog).toContainText("Fica como “Estudar embeddings”");
  });
});
