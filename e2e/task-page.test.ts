import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  createWithSteps,
  expectToast,
  taskCard,
  uniqueTitle,
} from "./fixtures";

/** Cria a tarefa e chega na tela dela pelo link do card aberto. */
async function openTaskPage(page: Page, title: string, steps: string[]) {
  await createWithSteps(page, title, "Nota inicial", steps);
  const card = taskCard(page, title);
  // Passos chegando devagar: clicar em "Detalhes" no meio do carregamento não
  // pode prender a tela no Hoje (antes, a próxima ação voltava para lá).
  const slowSteps = "**/api/tasks/*/subtasks";
  await page.route(slowSteps, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await card.getByRole("button", { name: "Mostrar detalhes" }).click();
  await card.getByRole("link", { name: /^Detalhes/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: title }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  await page.waitForLoadState("networkidle");
}

test.describe("tela da tarefa", () => {
  test("passos, lembretes, links e status mudam na hora", async ({ page }) => {
    const title = uniqueTitle("Tela da tarefa");
    await openTaskPage(page, title, ["Separar documentos"]);

    // A API demora: tudo aparece antes da resposta.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*", async (route) => {
      if (route.request().method() === "POST") {
        await gate;
      }
      await route.continue();
    });

    const step = page.getByRole("checkbox", { name: "Separar documentos" });
    await step.check();
    await expect(step).toBeChecked({ timeout: 1000 });

    await page.getByRole("button", { name: "+ Novo lembrete" }).click();
    await page.getByLabel("Sobre o que avisar").fill("Levar RG");
    await page.getByLabel("Data e hora do lembrete").fill("2030-01-15T09:30");
    await page.getByRole("button", { name: "Agendar", exact: true }).click();
    const reminders = page.getByRole("region", { name: "Lembretes" });
    await expect(reminders).toContainText("Levar RG", { timeout: 1000 });

    await page.getByRole("button", { name: "+ Link" }).click();
    await page.getByLabel("Link", { exact: true }).fill("example.com/doc");
    await page.getByLabel("Nome do link").fill("Documento base");
    await page.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(page.getByRole("link", { name: "Documento base" })).toBeVisible(
      { timeout: 1000 },
    );

    // Início e prioridade calculada moram aqui (o card só tem passos e nota).
    await expect(page.getByText("Prioridade calculada")).toBeVisible();
    await page.getByRole("button", { name: "+ Início" }).click();
    const start = page.getByLabel("Data de início");
    await start.fill("2030-01-10");
    await start.blur();
    await expect(start).toHaveValue("2030-01-10", { timeout: 1000 });

    await page.getByRole("button", { name: "Concluir tarefa" }).click();
    await expect(
      page.getByRole("button", { name: "Reabrir tarefa" }),
    ).toBeVisible({ timeout: 1000 });

    release();
    await page.unrouteAll({ behavior: "wait" });
    await expectToast(page, "Tarefa concluída");
    await expect(page).toHaveURL(/\/tasks\//);

    // Tudo ficou salvo no servidor.
    await page.reload();
    await expect(
      page.getByRole("checkbox", { name: "Separar documentos" }),
    ).toBeChecked();
    await expect(page.getByRole("region", { name: "Lembretes" })).toContainText(
      "Levar RG",
    );
    await expect(
      page.getByRole("link", { name: "Documento base" }),
    ).toHaveAttribute("href", "https://example.com/doc");
    await expect(
      page.getByRole("button", { name: "Reabrir tarefa" }),
    ).toBeVisible();
    await expect(page.getByLabel("Data de início")).toHaveValue("2030-01-10");
  });

  test("se a API falhar, o link novo some e avisa", async ({ page }) => {
    const title = uniqueTitle("Tela com falha");
    await openTaskPage(page, title, ["Um passo"]);

    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );

    await page.getByRole("button", { name: "+ Link" }).click();
    await page.getByLabel("Link", { exact: true }).fill("example.com/falha");
    await page.getByLabel("Nome do link").fill("Link que falha");
    await page.getByRole("button", { name: "Adicionar", exact: true }).click();

    await expect(
      page.getByText("Não foi possível adicionar o link"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Link que falha" })).toHaveCount(
      0,
    );
  });

  test("excluir pela tela volta para Hoje", async ({ page }) => {
    const title = uniqueTitle("Tela para excluir");
    await openTaskPage(page, title, ["Passo qualquer"]);

    await page.getByRole("button", { name: "Mais ações" }).click();
    await page.getByRole("button", { name: "Excluir…" }).click();
    await page.getByRole("button", { name: "Excluir tarefa" }).click();

    await expect(page).toHaveURL(/\/today$/);
    await expectToast(page, "Tarefa excluída");
    await expect(taskCard(page, title)).toHaveCount(0);
  });
});
