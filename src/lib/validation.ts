import { z } from "zod";

export const classifyInputSchema = z.object({
  player_name: z.string().trim().min(1).max(80).optional(),
  minutes: z
    .number({ error: "Menit bermain harus berupa angka" })
    .min(0, "Menit bermain tidak boleh negatif")
    .max(3420, "Menit bermain paling banyak 3420 (38 laga × 90 menit)"),
  xg: z
    .number({ error: "Gol harapan (xG) harus berupa angka" })
    .min(0, "Gol harapan (xG) tidak boleh negatif")
    .max(60, "Gol harapan (xG) paling banyak 60 dalam semusim"),
  shots: z
    .number({ error: "Tembakan harus berupa angka" })
    .min(0, "Tembakan tidak boleh negatif")
    .max(250, "Tembakan paling banyak 250 dalam semusim"),
  key_passes: z
    .number({ error: "Umpan kunci harus berupa angka" })
    .min(0, "Umpan kunci tidak boleh negatif")
    .max(250, "Umpan kunci paling banyak 250 dalam semusim"),
  assists: z
    .number({ error: "Assist harus berupa angka" })
    .min(0, "Assist tidak boleh negatif")
    .max(50, "Assist paling banyak 50 dalam semusim"),
}).superRefine((v, ctx) => {
  if (v.minutes === 0 && v.xg + v.shots + v.key_passes + v.assists > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["minutes"],
      message: "Menit bermain harus lebih dari 0 jika statistik lain terisi",
    });
  }
  // One shot is worth at most 1 xG.
  if (v.xg > v.shots) {
    ctx.addIssue({
      code: "custom",
      path: ["xg"],
      message: "Gol harapan (xG) tidak mungkin melebihi jumlah tembakan",
    });
  }
});

export type ClassifyInput = z.infer<typeof classifyInputSchema>;

export const bayesInputSchema = z.object({
  prevalence: z.number().min(0.001).max(0.999).default(0.25),
  sensitivity: z.number().min(0).max(1).default(0.85),
  specificity: z.number().min(0).max(1).default(0.8),
});
