"use client";

import { createContext, useContext } from "react";

type DayPlanActions = {
    /** Aceita (`true`) ou recusa (`false`): a tarefa muda de seção na hora e a API só confirma. */
    decide: (taskId: string, inPlan: boolean) => void;
    /** Põe estas tarefas no plano, nesta ordem (arrastar, "Aceitar todas"). */
    savePlan: (taskIds: string[], errorTitle: string) => void;
};

// Fora do TodayBoard (outras telas) não há plano para mudar: não faz nada.
export const DayPlanActionsContext = createContext<DayPlanActions>({
    decide: () => {},
    savePlan: () => {},
});

export function useDayPlanActions() {
    return useContext(DayPlanActionsContext);
}
