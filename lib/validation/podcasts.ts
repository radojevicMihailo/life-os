import { z } from "zod";

export const podcastListSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Unesi naziv liste.").max(120, "Naziv liste može imati najviše 120 znakova."),
});

export const podcastLinkSchema = z.object({
  id: z.uuid().optional(),
  listId: z.uuid({ error: "Izaberi postojeću listu." }),
  title: z.string().trim().min(1, "Unesi naziv podkasta ili epizode.").max(500),
  url: z.string().trim().max(4096).pipe(z.url({ error: "Unesi ispravan link sa https:// ili http://." }))
    .refine((value) => {
      const url = URL.parse(value);
      if (!url) return false;
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
    }, "Unesi javni web link sa https:// ili http://, bez korisničkog imena i lozinke."),
});
