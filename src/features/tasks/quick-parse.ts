import { getTodayDateKey } from "@/features/tasks/today";
import type { TaskPriority } from "@/types/tasks";

export type CategoryHint = "" | "mercado" | "financeiro" | "trabalho";

/** Em que Plano do dia a tarefa entra ao ser criada; vazio = em nenhum. */
export type PlanDay = "" | "today" | "tomorrow";

export type QuickParse = {
    /** Título sem as palavras que viraram prazo e prioridade. */
    title: string;
    /** Prazo `YYYY-MM-DD`; vazio = sem prazo. */
    dueDate: string;
    /** "hoje" e "amanhã" são intenção, não prazo: entram no Plano do dia, sem data de entrega. */
    plan: PlanDay;
    priority: TaskPriority;
    categoryHint: CategoryHint;
    /** Palavras reconhecidas, na ordem do texto, para mostrar à pessoa. */
    matched: string[];
};

// `\b` não vale para letras acentuadas ("amanhã"): fronteira por letra Unicode.
// O hífen conta como parte da palavra: "sexta-feira" não vira prazo.
function word(pattern: string, flags = "iu") {
    return new RegExp(`(?<![\\p{L}\\p{N}-])(?:${pattern})(?![\\p{L}\\p{N}-])`, flags);
}

const NO_DATE = "algum dia|sem pressa|sem data";
const TODAY = "hoje";
const TOMORROW = "amanhã|amanha";
const FRIDAY = "sexta";
const CRITICAL = "crítico|critico";
const URGENT = "urgente";
const WORK = "reunião|reuniao|poc|proposta|relatório|relatorio";
const DATE_AND_PRIORITY = [NO_DATE, TODAY, TOMORROW, FRIDAY, URGENT, CRITICAL].join("|");
const TRAILING_CONNECTOR = /\s+(?:para|de|com|o|a|em|na|no)$/iu;

/** Soma dias a uma data `YYYY-MM-DD`. */
export function shiftDateKey(dateKey: string, days: number) {
    const date = new Date(`${dateKey}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

function nextFriday(today: string) {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    return shiftDateKey(today, (5 - weekday + 7) % 7 || 7);
}

/** Lê prazo, prioridade e categoria do texto livre da nova tarefa. */
export function parseQuickText(text: string, today = getTodayDateKey()): QuickParse {
    // Sem nada no texto, fica em Sem pressa: prazo só quando a pessoa pede.
    let dueDate = "";
    let plan: PlanDay = "";

    if (word(NO_DATE).test(text)) {
        // "algum dia" vence qualquer outra palavra de data.
    } else if (word(TOMORROW).test(text)) {
        plan = "tomorrow";
    } else if (word(FRIDAY).test(text)) {
        dueDate = nextFriday(today);
    } else if (word(TODAY).test(text)) {
        plan = "today";
    }

    let priority: TaskPriority = "medium";
    if (word(CRITICAL).test(text)) {
        priority = "critical";
    } else if (word(URGENT).test(text)) {
        priority = "high";
    }

    let categoryHint: CategoryHint = "";
    if (word("mercado").test(text)) {
        categoryHint = "mercado";
    } else if (word("financeiro").test(text)) {
        categoryHint = "financeiro";
    } else if (word(WORK).test(text)) {
        categoryHint = "trabalho";
    }

    const matched = [...text.matchAll(word(DATE_AND_PRIORITY, "giu"))].map(
        (match) => match[0],
    );

    let title = text.replace(word(DATE_AND_PRIORITY, "giu"), " ");
    title = title.replace(/\s+/g, " ").trim();
    // "Pagar a conta de amanhã" → "Pagar a conta": some o conector que sobrou.
    title = title.replace(TRAILING_CONNECTOR, "");
    title = title ? title.charAt(0).toUpperCase() + title.slice(1) : text.trim();

    return { title, dueDate, plan, priority, categoryHint, matched };
}
