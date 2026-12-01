import { expect, test } from "@playwright/test";

import {
  fillNewTask,
  newTaskDialog,
  statusToast,
  todayKey,
  uniqueTitle,
} from "./fixtures";

test.describe("pop-up de nova tarefa", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/today");
    // O atalho só existe depois da hidratação do React.
    await page.waitForLoadState("networkidle");
  });

  test("abre com a tecla N e fecha com Esc", async ({ page }) => {
    const dialog = newTaskDialog(page);
    await expect(dialog).toBeHidden();

    await page.keyboard.press("n");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Título")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("os detalhes extras começam recolhidos e abrem ao clicar", async ({
    page,
  }) => {
    await page.keyboard.press("n");
    const dialog = newTaskDialog(page);
    const toggle = dialog.getByRole("button", { name: /Horário, início/ });

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(dialog.getByLabel("Horário")).toBeHidden();

    await toggle.click();
    await expect(dialog.getByLabel("Horário")).toBeVisible();
    await expect(dialog.getByLabel("Estimativa (min)")).toBeVisible();

    await dialog.getByRole("button", { name: "Menos detalhes" }).click();
    await expect(dialog.getByLabel("Horário")).toBeHidden();
  });

  test("abre pelo botão fixo e fecha no botão Fechar", async ({ page }) => {
    const dialog = newTaskDialog(page);

    await page.getByRole("button", { name: "Nova tarefa" }).click();
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Fechar" }).click();
    await expect(dialog).toBeHidden();
  });

  test("digitar a letra n em um campo não abre o pop-up", async ({ page }) => {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const title = newTaskDialog(page).getByLabel("Título");
    await title.pressSequentially("nnn");

    await expect(title).toHaveValue("nnn");
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });

  test("o menu superior não tem mais o botão Nova tarefa", async ({ page }) => {
    await expect(
      page
        .getByRole("navigation", { name: "Navegação principal" })
        .getByText("Nova tarefa"),
    ).toHaveCount(0);
  });

  for (const path of ["/timeline", "/calendar", "/rewards"]) {
    test(`funciona também em ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      await page.keyboard.press("n");
      const dialog = newTaskDialog(page);
      await expect(dialog).toBeVisible();
      // As categorias são carregadas ao abrir.
      await expect(
        dialog.getByRole("button", { name: /^Categoria:/ }),
      ).toBeVisible();
    });
  }

  test("criar tarefa em outra tela mantém a tela e confirma com toast", async ({
    page,
  }) => {
    const title = uniqueTitle("Tarefa de outra tela");
    await page.goto("/timeline");
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title, dueDate: todayKey() });
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    // Não redireciona: continua na Linha do Tempo, com o pop-up fechado.
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/timeline$/);

    const toast = statusToast(page, "Tarefa criada");
    await expect(toast).toBeVisible();
    await expect(toast).toContainText(title);

    // O link do aviso leva ao detalhe da tarefa recém-criada.
    await toast.getByRole("link", { name: "Abrir tarefa" }).click();
    await expect(page).toHaveURL(/\/tasks\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });

  test("o toast some sozinho e pode ser fechado", async ({ page }) => {
    await page.goto("/rewards");
    await page.waitForLoadState("networkidle");

    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title: uniqueTitle("Toast fecha") });
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    const toast = statusToast(page, "Tarefa criada");
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Fechar aviso" }).click();
    await expect(toast).toBeHidden();
  });

  test("Enter no título cria a tarefa", async ({ page }) => {
    const title = uniqueTitle("Criada com Enter");

    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await dialog.getByLabel("Título").fill(title);
    await dialog.getByLabel("Título").press("Enter");

    await expect(dialog).toBeHidden();
    await expect(statusToast(page, "Tarefa criada")).toContainText(title);
  });

  test("observações e passos entram na tarefa criada", async ({ page }) => {
    const title = uniqueTitle("Com passos");

    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title });
    await dialog.getByLabel("Observações").fill("Levar a proposta impressa");

    // Enter cria a próxima linha; Backspace numa linha vazia a remove.
    await dialog.getByRole("button", { name: "Adicionar um passo" }).click();
    await dialog.getByLabel("Passo 1", { exact: true }).fill("Revisar slides");
    await dialog.getByLabel("Passo 1", { exact: true }).press("Enter");
    await expect(dialog.getByLabel("Passo 2", { exact: true })).toBeFocused();
    await dialog.getByLabel("Passo 2", { exact: true }).fill("Confirmar sala");
    await dialog.getByLabel("Passo 2", { exact: true }).press("Enter");
    await dialog.getByLabel("Passo 3", { exact: true }).press("Backspace");
    await expect(dialog.getByLabel("Passo 3", { exact: true })).toHaveCount(0);
    await expect(dialog.getByLabel("Passo 2", { exact: true })).toBeFocused();

    await dialog.getByRole("button", { name: "Criar tarefa" }).click();
    const toast = statusToast(page, "Tarefa criada");
    await toast.getByRole("link", { name: "Abrir tarefa" }).click();

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByText("Levar a proposta impressa")).toBeVisible();
    await expect(page.getByText("0 de 2 concluídas")).toBeVisible();
    await expect(page.getByText("Revisar slides")).toBeVisible();
    await expect(page.getByText("Confirmar sala")).toBeVisible();
  });

  test("abre na hora e cria assim que as categorias chegam", async ({
    page,
  }) => {
    const title = uniqueTitle("Antes de carregar");
    // Segura as server actions (categorias e criação) por um tempo.
    await page.route("**/today", async (route) => {
      if (route.request().method() === "POST") {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      await route.continue();
    });

    await page.keyboard.press("n");
    const dialog = newTaskDialog(page);
    await expect(dialog).toBeVisible();

    // Dá para digitar e mandar criar antes das categorias chegarem.
    await dialog.getByLabel("Título").fill(title);
    await expect(dialog.getByText("Carregando categorias…")).toBeVisible();
    await dialog.getByLabel("Título").press("Enter");

    await expect(dialog).toBeHidden();
    await expect(statusToast(page, "Tarefa criada")).toContainText(title);
  });
});
