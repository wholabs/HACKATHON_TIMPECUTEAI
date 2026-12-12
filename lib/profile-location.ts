import { z } from "zod";

export const profileLocationSchema = z
  .object({
    consent: z.literal(true).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    districtCode: z.string().trim().min(1).max(30).optional(),
  })
  .strict()
  .refine(
    (input) => {
      const hasCoordinates =
        input.latitude !== undefined || input.longitude !== undefined;
      if (hasCoordinates) {
        return (
          input.latitude !== undefined &&
          input.longitude !== undefined &&
          input.consent === true
        );
      }
      return input.consent === undefined && input.districtCode !== undefined;
    },
    {
      message:
        "Perubahan wilayah memerlukan kode wilayah; koordinat hanya boleh disimpan dengan consent: true.",
    },
  );
