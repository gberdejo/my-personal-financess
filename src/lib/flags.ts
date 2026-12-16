import type { FlagColor } from "@/generated/prisma/client";

// Paleta fija de las marcas. Clases completas (Tailwind no ve clases armadas al vuelo):
// `dot` para el punto de color y `chip` para la etiqueta, en modo claro y oscuro.
export const FLAG_COLORS: Record<FlagColor, { label: string; dot: string; chip: string }> = {
  RED: { label: "Rojo", dot: "bg-red-500", chip: "bg-red-500/10 text-red-700 dark:text-red-300" },
  ORANGE: { label: "Naranja", dot: "bg-orange-500", chip: "bg-orange-500/10 text-orange-700 dark:text-orange-300" },
  AMBER: { label: "Ámbar", dot: "bg-amber-500", chip: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  GREEN: { label: "Verde", dot: "bg-green-500", chip: "bg-green-500/10 text-green-700 dark:text-green-300" },
  TEAL: { label: "Turquesa", dot: "bg-teal-500", chip: "bg-teal-500/10 text-teal-700 dark:text-teal-300" },
  BLUE: { label: "Azul", dot: "bg-blue-500", chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  VIOLET: { label: "Violeta", dot: "bg-violet-500", chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
  PINK: { label: "Rosa", dot: "bg-pink-500", chip: "bg-pink-500/10 text-pink-700 dark:text-pink-300" },
};

export const FLAG_COLOR_ORDER = Object.keys(FLAG_COLORS) as FlagColor[];

export const FLAG_NAME_MAX = 30;

export function isFlagColor(value: string): value is FlagColor {
  return value in FLAG_COLORS;
}

// "Me deben", "me deben" y "Mé debén" cuentan como el mismo nombre.
export function normalizeFlagName(name: string) {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("es-PE");
}

export type FlagView = { id: string; name: string; color: FlagColor };
