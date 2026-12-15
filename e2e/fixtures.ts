import { expect, type Locator, type Page } from "@playwright/test";

// Credenciais do usuário de teste criado/reutilizado pelo setup.
export const E2E_EMAIL = "e2e@slothdule.dev";
export const E2E_PASSWORD = "slothdule-e2e-123456";
export const E2E_TITLE_PREFIX = "[e2e]";
// Categoria criada pelo setup, escolhida nas tarefas criadas pelos testes.
export const E2E_CATEGORY_NAME = "E2E";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8002";
export const AUTH_STATE_PATH = ".playwright/.auth/user.json";

const APP_TIME_ZONE = "America/Sao_Paulo";

export function uniqueTitle(base: string) {
  return `${E2E_TITLE_PREFIX} ${base} ${Date.now().toString(36)}`;
}

/**
 * Mesma regra do app (src/features/tasks/today.ts): data de hoje em São Paulo,
 * com o dia virando às 4h.
 */
export function todayKey(offsetDays = 0) {
  const date = new Date(Date.now() - 4 * 60 * 60 * 1000);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: APP_TIME_ZONE,
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

export function newTaskDialog(page: Page) {
  return page.getByRole("dialog", { name: "Nova tarefa" });
}

/**
 * Preenche a nova tarefa: título, categoria E2E e, se vier, um prazo exato ou
 * "Hoje" (direto no plano, sem prazo). Sem nenhum dos dois, fica em Sem pressa.
 */
export async function fillNewTask(
  dialog: Locator,
  options: { title: string; dueDate?: string; today?: boolean },
) {
  await dialog.getByLabel("Título").fill(options.title);
  await dialog.getByRole("button", { name: /^Categoria:/ }).click();
  await dialog
    .getByRole("option", { name: E2E_CATEGORY_NAME, exact: true })
    .click();

  if (options.today) {
    await dialog.getByRole("button", { name: /^Quando:/ }).click();
    await dialog.getByRole("option", { name: "Hoje" }).click();
  }

  if (options.dueDate !== undefined) {
    await dialog.getByRole("button", { name: /^Quando:/ }).click();
    await dialog.getByRole("option", { name: "Tem prazo…" }).click();
    await dialog.getByLabel("Data do prazo").fill(options.dueDate);
  }
}

export function taskCard(page: Page, title: string) {
  return page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

export function statusToast(page: Page, text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

export async function createTaskByForm(
  page: Page,
  options: { title: string; dueDate: string },
) {
  await page.goto("/today");
  // Sem hidratar, o clique no botão (ou a tecla N) não faz nada.
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const dialog = newTaskDialog(page);
  await fillNewTask(dialog, options);
  await dialog.getByRole("button", { name: "Criar tarefa" }).click();

  await expectToastAndOpenTask(page, "Tarefa criada", options.title);
}

async function expectToastAndOpenTask(
  page: Page,
  toastText: string,
  title: string,
) {
  await expectToast(page, toastText);
  await expect(taskCard(page, title)).toBeVisible();
}

export async function expectToast(page: Page, text: string) {
  await expect(statusToast(page, text)).toBeVisible();
}

export async function readLeafBalance(page: Page) {
  // O saldo vive no menu lateral (desktop), em todas as telas do app.
  const headerText = await page
    .getByRole("complementary")
    .locator("p")
    .filter({ hasText: "Folhinhas" })
    .first()
    .textContent();

  const match = headerText?.match(/(\d+)\s*Folhinhas/);
  const balance = Number(match?.[1]);

  if (!Number.isFinite(balance)) {
    throw new Error("Não foi possível ler o saldo de Folhinhas no menu lateral.");
  }

  return balance;
}

/** Cria pela modal uma tarefa de hoje com observação e passos. */
export async function createWithSteps(
  page: Page,
  title: string,
  note: string,
  steps: string[],
) {
  await page.goto("/today");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const dialog = newTaskDialog(page);
  await fillNewTask(dialog, { title, dueDate: todayKey() });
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
