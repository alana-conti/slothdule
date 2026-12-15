import { expect, test, type Page } from "@playwright/test";

import {
  createTaskByForm,
  fillNewTask,
  newTaskDialog,
  taskCard,
  todayKey,
  uniqueTitle,
} from "./fixtures";

/**
 * Faz a ação e espera a resposta dela. As actions vão numa fila: recarregar
 * com uma ainda na fila perde a mudança (a tela já mudou antes da resposta).
 */
async function untilSaved(page: Page, act: () => Promise<unknown>) {
  const saved = page.waitForResponse((res) => res.request().method() === "POST");
  await act();
  await saved;
}

function section(page: Page, heading: string) {
  return page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: heading, exact: true }) });
}

test.describe("plano do dia", () => {
  test("aceitar põe no plano; recusar deixa em Também para hoje, de onde dá para trazer", async ({
    page,
  }) => {
    const accepted = uniqueTitle("Plano aceita");
    const declined = uniqueTitle("Plano recusada");
    await createTaskByForm(page, { title: accepted, dueDate: todayKey() });
    await createTaskByForm(page, { title: declined, dueDate: todayKey() });

    const suggestions = page.getByRole("region", { name: "Sugestões para o plano" });
    const plan = page.getByRole("list", { name: "Plano do dia, em ordem" });
    await expect(taskCard(page, accepted)).toBeVisible();
    await expect(suggestions).toContainText(accepted);
    await expect(suggestions).toContainText(declined);

    await untilSaved(page, () =>
      taskCard(page, accepted).getByRole("button", { name: "Aceitar" }).click(),
    );
    await expect(plan).toContainText(accepted);

    await untilSaved(page, () =>
      taskCard(page, declined).getByRole("button", { name: "Hoje não" }).click(),
    );
    const outside = section(page, "Também para hoje");
    await expect(outside).toContainText(declined);
    await expect(suggestions.filter({ hasText: declined })).toHaveCount(0);

    // Vale depois de recarregar e pode voltar para o plano.
    await page.reload();
    await expect(plan).toContainText(accepted);
    await taskCard(page, declined).getByRole("button", { name: "Pôr no plano" }).click();
    await expect(plan).toContainText(declined);

    // Tirar do plano devolve para Também para hoje.
    const card = taskCard(page, declined);
    await card.getByRole("button", { name: "Mostrar detalhes" }).click();
    await card.getByRole("button", { name: "Tirar do plano" }).click();
    await expect(outside).toContainText(declined);
  });

  test("criada para Hoje entra direto no plano, sem prazo; tirar do plano devolve para Sem pressa", async ({
    page,
  }) => {
    const title = uniqueTitle("Intencao do dia");
    await page.goto("/today");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title, today: true });
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    const plan = page.getByRole("list", { name: "Plano do dia, em ordem" });
    await expect(plan).toContainText(title);
    const card = taskCard(page, title);
    // Intenção não é prazo: nada de "Adiantada" nem data de entrega.
    await expect(card).not.toContainText("Adiantada");
    await expect(card.getByRole("button", { name: "Alterar prazo" })).toHaveText("Sem prazo");

    await card.getByRole("button", { name: "Mostrar detalhes" }).click();
    await untilSaved(page, () =>
      card.getByRole("button", { name: "Tirar do plano" }).click(),
    );
    // Sai do Hoje na hora, sem passar por "Também para hoje".
    await expect(taskCard(page, title)).toHaveCount(0);

    await page.goto("/later");
    await expect(taskCard(page, title)).toBeVisible();
  });

  test("criada para Amanhã fica fora do plano de hoje, sem prazo, nas próximas", async ({
    page,
  }) => {
    const title = uniqueTitle("Intencao do dia seguinte");
    await page.goto("/today");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const dialog = newTaskDialog(page);
    await fillNewTask(dialog, { title });
    await dialog.getByRole("button", { name: /^Quando:/ }).click();
    await dialog.getByRole("option", { name: "Amanhã" }).click();
    await dialog.getByRole("button", { name: "Criar tarefa" }).click();

    const upcoming = section(page, "Próximas tarefas");
    await expect(upcoming).toContainText(title);
    await expect(
      upcoming.locator("article").filter({ hasText: title }).getByRole("button", { name: "Alterar prazo" }),
    ).toHaveText("Sem prazo");
    // Nem no plano de hoje, nem sugerida (a lista e a região podem nem existir).
    await expect(
      page.getByRole("list", { name: "Plano do dia, em ordem" }).filter({ hasText: title }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Sugestões para o plano" }).filter({ hasText: title }),
    ).toHaveCount(0);
  });

  test("aceitar, recusar e aceitar todas movem a tarefa na hora; se a API falhar, volta", async ({
    page,
  }) => {
    const titles = [1, 2, 3, 4, 5].map((n) => uniqueTitle(`Plano rapida ${n}`));
    const [one, two, three, four, five] = titles;
    for (const title of titles) {
      await createTaskByForm(page, { title, dueDate: todayKey() });
    }

    const suggestions = page.getByRole("region", { name: "Sugestões para o plano" });
    const plan = page.getByRole("list", { name: "Plano do dia, em ordem" });
    await expect(suggestions).toContainText(five);

    // A API demora: a tarefa já tem de estar no lugar novo antes da resposta.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/*", async (route) => {
      if (route.request().method() === "POST") {
        await gate;
      }
      await route.continue();
    });

    await taskCard(page, one).getByRole("button", { name: "Aceitar" }).click();
    await expect(plan).toContainText(one, { timeout: 1000 });
    await expect(suggestions.filter({ hasText: one })).toHaveCount(0);

    await taskCard(page, two).getByRole("button", { name: "Hoje não" }).click();
    await expect(section(page, "Também para hoje")).toContainText(two, { timeout: 1000 });

    // Cinco sai das sugestões (volta no teste de falha); aceitar todas leva três e quatro.
    await taskCard(page, five).getByRole("button", { name: "Hoje não" }).click();
    await page.getByRole("button", { name: "Aceitar todas" }).click();
    await expect(plan).toContainText(three, { timeout: 1000 });
    await expect(plan).toContainText(four, { timeout: 1000 });

    // O Next envia as ações uma de cada vez: espera as quatro terminarem antes de recarregar.
    let saved = 0;
    page.on("response", (res) => {
      if (res.request().method() === "POST") saved += 1;
    });
    release();
    await expect.poll(() => saved).toBe(4);
    await page.unrouteAll({ behavior: "wait" });
    await page.reload();
    await expect(plan).toContainText(four);

    // Falha da API: a tarefa volta para onde estava e aparece o aviso.
    await page.route("**/*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await taskCard(page, five).getByRole("button", { name: "Pôr no plano" }).click();
    await expect(page.getByText("Não foi possível mudar o plano")).toBeVisible();
    await expect(plan).not.toContainText(five);
    await expect(section(page, "Também para hoje")).toContainText(five);
  });

  test("reordenar pelo teclado muda a ordem e ela fica salva", async ({
    page,
  }) => {
    const first = uniqueTitle("Plano primeira");
    const second = uniqueTitle("Plano segunda");
    await createTaskByForm(page, { title: first, dueDate: todayKey() });
    await createTaskByForm(page, { title: second, dueDate: todayKey() });

    const plan = page.getByRole("list", { name: "Plano do dia, em ordem" });
    for (const title of [first, second]) {
      await untilSaved(page, () =>
        taskCard(page, title).getByRole("button", { name: "Aceitar" }).click(),
      );
      await expect(plan).toContainText(title);
    }

    const order = async () =>
      (await plan.getByRole("heading", { level: 3 }).allTextContents()).filter(
        (text) => text === first || text === second,
      );
    await expect.poll(order).toEqual([first, second]);

    // Com o foco no botão Mover, a seta já move uma posição (sem pegar e soltar).
    const handle = page.getByRole("button", { name: `Mover ${second}:` });
    await handle.focus();
    // A ordem muda na hora; esperamos a API confirmar antes de recarregar.
    const saved = page.waitForResponse((res) => res.request().method() === "POST");
    await page.keyboard.press("ArrowUp");
    await expect.poll(order).toEqual([second, first]);
    // O foco segue a tarefa: dá para continuar apertando as setas.
    await expect(handle).toBeFocused();
    await saved;

    await page.reload();
    await expect.poll(order).toEqual([second, first]);
  });

  test("arrastar o próprio card com o mouse muda a ordem; clicar segue abrindo os detalhes", async ({
    page,
  }) => {
    const first = uniqueTitle("Card primeira");
    const second = uniqueTitle("Card segunda");
    await createTaskByForm(page, { title: first, dueDate: todayKey() });
    await createTaskByForm(page, { title: second, dueDate: todayKey() });

    const plan = page.getByRole("list", { name: "Plano do dia, em ordem" });
    for (const title of [first, second]) {
      await untilSaved(page, () =>
        taskCard(page, title).getByRole("button", { name: "Aceitar" }).click(),
      );
      await expect(plan).toContainText(title);
    }

    const order = async () =>
      (await plan.getByRole("heading", { level: 3 }).allTextContents()).filter(
        (text) => text === first || text === second,
      );
    await expect.poll(order).toEqual([first, second]);

    // Pega pelo título e solta em cima da primeira.
    await taskCard(page, second).scrollIntoViewIfNeeded();
    const from = await taskCard(page, second).getByRole("heading").boundingBox();
    const to = await taskCard(page, first).boundingBox();
    if (!from || !to) throw new Error("cards fora da tela");
    await page.mouse.move(from.x + 20, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y - 10, { steps: 5 });
    await page.mouse.move(from.x + 20, to.y + 5, { steps: 10 });
    await untilSaved(page, () => page.mouse.up());
    await expect.poll(order).toEqual([second, first]);
    // Arrastar não conta como clique: o título não entrou em edição.
    await expect(plan.getByLabel("Título da tarefa")).toHaveCount(0);

    await page.reload();
    await expect.poll(order).toEqual([second, first]);
  });
});
