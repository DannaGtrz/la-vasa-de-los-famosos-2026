import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Ingresa el usuario").max(60),
  password: z.string().min(1, "Ingresa la contraseña").max(120),
});

export const candidateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(80, "Máximo 80 caracteres"),
  subtitle: z.string().trim().max(80, "Máximo 80 caracteres").optional().default(""),
  bio: z.string().trim().max(240, "Máximo 240 caracteres").optional().default(""),
  photoUrl: z
    .string()
    .trim()
    .min(1, "La fotografía es obligatoria")
    .max(500)
    .refine(
      (val) =>
        val.startsWith("/api/uploads/") ||
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("/"),
      "URL de fotografía no válida"
    ),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const pollCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "El título debe tener al menos 3 caracteres")
    .max(120, "Máximo 120 caracteres"),
  description: z.string().trim().max(300).optional().default(""),
  finalistsCount: z.number().int().min(1).max(20).optional().default(4),
  maxVotesPerGuest: z.number().int().min(1).max(10).optional().default(1),
  requireGuestCode: z.boolean().optional().default(false),
  candidateIds: z
    .array(z.string().min(1))
    .min(2, "Selecciona al menos 2 participantes"),
  setAsCurrent: z.boolean().optional().default(true),
});

export const pollUpdateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(300).optional(),
  finalistsCount: z.number().int().min(1).max(20).optional(),
  maxVotesPerGuest: z.number().int().min(1).max(10).optional(),
  requireGuestCode: z.boolean().optional(),
  candidateIds: z.array(z.string().min(1)).min(2).optional(),
});

export const pollStatusActionSchema = z.object({
  action: z.enum([
    "activate",
    "pause",
    "resume",
    "close",
    "set-current",
    "reveal",
    "hide-results",
  ]),
});

export const pollResetSchema = z.object({
  confirmation: z.literal("REINICIAR"),
});

export const voteSchema = z.object({
  pollId: z.string().min(1, "Encuesta requerida"),
  candidateId: z.string().min(1, "Participante requerido"),
  deviceFingerprint: z
    .string()
    .trim()
    .min(8, "Identificador de dispositivo inválido")
    .max(128),
  guestCode: z
    .string()
    .trim()
    .max(40, "Código de invitado demasiado largo")
    .optional()
    .default(""),
});

export const guestBatchCreateSchema = z.object({
  count: z.number().int().min(1, "Mínimo 1 código").max(2000, "Máximo 2000 por lote"),
  prefix: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .regex(/^[A-Z0-9-]+$/i, "El prefijo solo puede contener letras, números y guiones")
    .optional()
    .default("VASA"),
  tableLabel: z.string().trim().max(40).optional().default(""),
  pollId: z.string().trim().optional().nullable(),
  guestNames: z.array(z.string().trim().max(80)).max(2000).optional(),
});

export const guestStatusUpdateSchema = z.object({
  status: z.enum(["ACTIVE", "REVOKED"]),
});

export const settingsUpdateSchema = z.object({
  publicBaseUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (val) =>
        val === "" ||
        val.startsWith("http://") ||
        val.startsWith("https://"),
      "La URL debe comenzar con http:// o https://"
    ),
});
