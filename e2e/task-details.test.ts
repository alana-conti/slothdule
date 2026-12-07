import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  expectToast,
  fillNewTask,
  newTaskDialog,
  taskCard,
  uniqueTitle,
} from "./fixtures";

/** Cria pela modal uma tarefa de hoje com observação e passos. */
async function createWithSteps(
  page: Page,
  title: string,
  note: string,
  steps: string[],
) {
  await page.goto("/today");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const dialog = newTaskDialog(page);
  await fillNewTask(dialog, { title });
  await dialog.getByLabel("Observações").fill(note);

  await dialog.getByRole("button", { name: "Adicionar um passo" }).click();
  for (const [index, step] of steps.entries()) {
    const input = dialog.getByLabel(`Passo ${index + 1}`, { exact: true });
    await input.fill(step);
    if (index < steps.length - 1) {
      await input.press("Enter");
    }
  }

  await dialog.getByRole("button", { name: "Criar tarefa" }).click();
  await expectToast(page, "Tarefa criada");
  await expect(taskCard(page, title)).toBeVisible();
}

test.describe("card aberto da tarefa", () => {
  test("mostra observações e passos, e tudo muda na hora", async ({ page }) => {
    const title = uniqueTitle("Card com passos");
    await createWithSteps(page, title, "Levar a proposta impressa", [
      "Revisar slides",
      "Confirmar sala",
    ]);

    const card = taskCard(page, title);
    // Fechado, o card já avisa que há passos e observação.
    await expect(card).toContainText("0/2 passos");
    await expect(card).toContainText("Nota");

    await card.getByRole("button", { name: "Mostrar detalhes" }).click();
    await expect(card.getByRole("region", { name: "Observações" })).toContainText(
      "Levar a proposta impressa",
    );
    const first = card.getByRole("checkbox", { name: "Revisar slides" });
    await expect(first).not.toBeChecked();

    // Os outros detalhes começam recolhidos e abrem ao clicar.
    const more = card.getByRole("button", { name: /^Detalhes/ });
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(card.getByLabel("Início")).toBeHidden();
    await more.click();
    await expect(card.getByLabel("Início")).toBeVisible();
    await expect(card).toContainText("Lembrete");

    // A API demora: o passo e o contador mudam antes da resposta.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*", async (route) => {
      if (route.request().method() === "POST") {
        await gate;
      }
      await route.continue();
    });
    await first.check();
    await expect(first).toBeChecked({ timeout: 1000 });
    await expect(card).toContainText("1/2 passos", { timeout: 1000 });
    release();
    await page.unrouteAll({ behavior: "wait" });

    // Adicionar e remover passos, e editar a observação ali mesmo.
    await card.getByRole("button", { name: "Adicionar um passo" }).click();
    await card.getByLabel("Novo passo").fill("Mandar convite");
    await card.getByLabel("Novo passo").press("Enter");
    await card.getByLabel("Novo passo").fill("Passo à toa");
    await card.getByLabel("Novo passo").press("Enter");
    await card.getByLabel("Novo passo").press("Escape");
    await expect(card.getByRole("checkbox", { name: "Mandar convite" })).toBeVisible();
    await card.getByRole("button", { name: "Remover passo: Passo à toa" }).click();
    await expect(card.getByRole("checkbox", { name: "Passo à toa" })).toHaveCount(0);
    await expect(card).toContainText("1/3 passos");

    await card.getByRole("button", { name: "Editar observações" }).click();
    await card.getByRole("textbox", { name: "Observações" }).fill("Levar duas cópias");
    await card.getByRole("textbox", { name: "Observações" }).press("Tab");
    await expectToast(page, "Tarefa atualizada");

    // Tudo ficou salvo no servidor.
    await page.reload();
    const reloaded = taskCard(page, title);
    await expect(reloaded).toContainText("1/3 passos");
    await reloaded.getByRole("button", { name: "Mostrar detalhes" }).click();
    await expect(
      reloaded.getByRole("checkbox", { name: "Revisar slides" }),
    ).toBeChecked();
    await expect(
      reloaded.getByRole("checkbox", { name: "Mandar convite" }),
    ).toBeVisible();
    await expect(
      reloaded.getByRole("region", { name: "Observações" }),
    ).toContainText("Levar duas cópias");
  });

  test("se a API falhar, o passo volta como estava", async ({ page }) => {
    const title = uniqueTitle("Passo que falha");
    await createWithSteps(page, title, "Qualquer nota", ["Ligar para o banco"]);

    const card = taskCard(page, title);
    await card.getByRole("button", { name: "Mostrar detalhes" }).click();
    const step = card.getByRole("checkbox", { name: "Ligar para o banco" });
    await expect(step).not.toBeChecked();

    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await step.check();

    await expect(page.getByText("Não foi possível marcar o passo")).toBeVisible();
    await expect(step).not.toBeChecked();
    await expect(card).toContainText("0/1 passos");
  });
});
