import { z } from "zod";
export const reportTypes = {
  trail: "Trazado",
  access: "Acceso",
  details: "Datos de la ruta",
  other: "Otro",
} as const;
export const reportSchema = z.object({
  routeId: z.string().regex(/^[\w-]{1,128}$/),
  kind: z.enum(["trail", "access", "details", "other"]),
  note: z
    .string()
    .trim()
    .min(6, "Describe el problema con al menos 6 caracteres.")
    .max(500, "Usa hasta 500 caracteres."),
});
export type RouteReport = z.infer<typeof reportSchema>;
export type OpenReport = RouteReport & { id: string; title: string };
