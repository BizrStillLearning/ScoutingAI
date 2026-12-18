import { z } from "zod";

export const classifyInputSchema = z.object({
  player_name: z.string().trim().min(1).max(80).optional(),
  minutes: z
    .number({ error: "minutes harus berupa angka" })
    .min(0, "minutes tidak boleh negatif (>= 0)")
    .max(3420, "minutes melampaui batas maksimal 38 × 90 menit (<= 3420)"),
  xg: z
    .number({ error: "xg harus berupa angka" })
    .min(0, "xg tidak boleh negatif (>= 0)")
    .max(60, "xg di luar rentang realistis pemain semusim (<= 60)"),
  shots: z
    .number({ error: "shots harus berupa angka" })
    .min(0, "shots tidak boleh negatif (>= 0)")
    .max(250, "shots di luar rentang realistis pemain semusim (<= 250)"),
  key_passes: z
    .number({ error: "key_passes harus berupa angka" })
    .min(0, "key_passes tidak boleh negatif (>= 0)")
    .max(250, "key_passes di luar rentang realistis (<= 250)"),
  assists: z
    .number({ error: "assists harus berupa angka" })
    .min(0, "assists tidak boleh negatif (>= 0)")
    .max(50, "assists di luar rentang realistis (<= 50)"),
}).superRefine((v, ctx) => {
  if (v.minutes === 0 && v.xg + v.shots + v.key_passes + v.assists > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["minutes"],
      message: "minutes harus > 0 bila pemain memiliki statistik lain",
    });
  }
  // One shot is worth at most 1 xG.
  if (v.xg > v.shots) {
    ctx.addIssue({
      code: "custom",
      path: ["xg"],
      message: "xg tidak mungkin melebihi jumlah shots",
    });
  }
});

export type ClassifyInput = z.infer<typeof classifyInputSchema>;

export const bayesInputSchema = z.object({
  prevalence: z.number().min(0.001).max(0.999).default(0.25),
  sensitivity: z.number().min(0).max(1).default(0.85),
  specificity: z.number().min(0).max(1).default(0.8),
});
