"use server";

import { getAccounts } from "@/features/accounts/queries";
import { getCategories, getFrequentCategoryIds, getReasonSuggestions } from "@/features/categories/queries";

// Lo que necesita "Nuevo movimiento" fuera de Transacciones (el "+" de la barra del celular):
// se pide al tocarlo para no cargarlo en cada página. Cada query ya filtra por el usuario.
export async function getTransactionFormData() {
  const [accounts, incomeCategories, expenseCategories, frequentCategoryIds, reasonSuggestions] = await Promise.all([
    getAccounts(),
    getCategories("INCOME"),
    getCategories("EXPENSE"),
    getFrequentCategoryIds(),
    getReasonSuggestions(),
  ]);
  return { accounts, incomeCategories, expenseCategories, frequentCategoryIds, reasonSuggestions };
}

export type TransactionFormData = Awaited<ReturnType<typeof getTransactionFormData>>;
