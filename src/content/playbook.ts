/**
 * Myyntipuut, jotka ohjaavat myyjää (content/myyntipuut/):
 * - _myyntilogiikka.yaml: yhteinen päättelypuu ja hinnoittelu kaikille tuotteille.
 * - <tuote-id>.yaml: tuotteen myyntikulmat ja hinnoittelun poikkeukset. Oma puu korvaa yhteisen.
 * - _ostajat.yaml: ostajakohtaiset säädöt kaikille tuotteille.
 * Formaatin kuvaus: content/myyntipuut/README.md.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { ContentError, contentDir } from "./loader.js";

const text = z.string().trim().min(1, "ei saa olla tyhjä");
const meter = z.number().int().min(0).max(100);
const ratio = z.number().positive().max(10);

export const BUDGET_CLASSES = ["pieni", "keskikokoinen", "iso"] as const;
export type BudgetClass = (typeof BUDGET_CLASSES)[number];

/** Säännön ehdot. Kaikkien annettujen ehtojen pitää täyttyä. Puuttuva ehto ei rajaa. */
export const ConditionSchema = z
  .object({
    tila: z.enum(["aktiivinen", "viimeinen_tarjous"]),
    tarjous: z.boolean(),
    tarjous_vähintään_arviosta: ratio,
    tarjous_yli_alimman: z.boolean(),
    kiinnostus_vähintään: meter,
    kiinnostus_alle: meter,
    epäluulo_vähintään: meter,
    epäluulo_alle: meter,
    heikkous_löydetty: z.boolean(),
    hinta_pyydetty: z.boolean(),
    vuoro_enintään: z.number().int().min(0),
    vuoro_vähintään: z.number().int().min(0),
    vuoroja_enintään: z.number().int().min(0),
  })
  .partial()
  .strict();

export const ActionSchema = z
  .object({
    toiminto: z.enum(["puhu", "hyväksy", "hylkää"]).default("puhu"),
    /** Ohje kielimallille: mitä tällä vuorolla tehdään. */
    taktiikka: text.optional(),
    /** Myyntikulman nimi tiedoston kulmista, tai "vihje" = ostajan heikkousvihje. */
    kulma: text.optional(),
    /**
     * ei = älä mainitse hintaa, pyydä = pyydä arvioon perustuva hinta, pidä = toista edellinen pyyntö,
     * laske = laske edellistä pyyntöä, vastatarjous = puolivälissä ostajan tarjouksen ja tavoitehinnan välillä.
     */
    hinta: z.enum(["ei", "pyydä", "pidä", "laske", "vastatarjous"]).default("ei"),
    /** Pyynnön kerroin arvioidusta maksukyvystä (korvaa hinnoittelu.pyyntö). */
    kerroin: ratio.optional(),
  })
  .strict();

export const RuleSchema = z.object({ nimi: text, kun: ConditionSchema.default({}), tee: ActionSchema }).strict();

export const PricingSchema = z
  .object({
    /** Arvio ostajan budjetista euroina budjettiluokan mukaan (pelaaja näkee luokan ostajalistassa). */
    budjetti: z.object({ pieni: z.number().positive(), keskikokoinen: z.number().positive(), iso: z.number().positive() }).strict(),
    /** Pyyntö = arvioitu maksukyky × tämä. */
    pyyntö: ratio,
    /** "laske": uusi pyyntö = edellinen × (1 − laske). */
    laske: z.number().min(0.05).max(0.6),
    /** Alin hinta euroina: pyyntö ei mene tämän alle, ja tarjous_yli_alimman vertaa tähän. */
    alin_eur: z.number().min(0),
    /** Hinnan yläraja = katto × arvioitu maksukyky (vähintään puolikas budjettiarvio). */
    katto: ratio,
  })
  .strict();

export const BuyerTuningSchema = z
  .object({
    /** Ostajan budjettiarvio euroina (korvaa budjettiluokan arvion). Opittu aiemmista peleistä. */
    budjetti: z.number().positive().optional(),
    /** Hinnoittelun säädöt tälle ostajalle. */
    hinnoittelu: PricingSchema.omit({ budjetti: true }).partial().optional(),
    /** Lisäohje kielimallille joka vuorolla. */
    ohje: text.optional(),
    /** Näiden nimiset puun säännöt ohitetaan tämän ostajan kanssa. */
    ohita: z.array(text).optional(),
    /** Säännöt, jotka käydään läpi ennen puun sääntöjä. */
    säännöt: z.array(RuleSchema).optional(),
  })
  .strict();

export const PlaybookSchema = z
  .object({
    tuote: z.string().regex(/^[a-z0-9-]+$/),
    /** Myyntikulmat: mitä tuotteesta kannattaa sanoa. Säännöt viittaavat näihin nimellä. */
    kulmat: z.record(z.string(), text),
    hinnoittelu: PricingSchema,
    /** Tuote- ja ostajakohtaiset säädöt (yhdistetään _ostajat.yaml:n säätöjen päälle). */
    ostajat: z.record(z.string(), BuyerTuningSchema).default({}),
    /** Päättelypuu: säännöt käydään ylhäältä alas, ja ensimmäinen, jonka ehdot täyttyvät, valitaan. */
    puu: z.array(RuleSchema).min(1),
  })
  .strict()
  .superRefine((pb, ctx) => {
    const rules = [...pb.puu, ...Object.values(pb.ostajat).flatMap((o) => o.säännöt ?? [])];
    for (const r of rules) {
      const k = r.tee.kulma;
      if (k && k !== "vihje" && !(k in pb.kulmat)) ctx.addIssue({ code: "custom", path: ["puu"], message: `säännön "${r.nimi}" kulmaa "${k}" ei ole kulmissa` });
    }
    const last = pb.puu.at(-1)!;
    if (Object.keys(last.kun).length > 0) ctx.addIssue({ code: "custom", path: ["puu"], message: "viimeisellä säännöllä ei saa olla ehtoja (se on oletussiirto)" });
  });

const BuyersFile = z.object({ ostajat: z.record(z.string(), BuyerTuningSchema) }).strict();

/** Yhteinen myyntilogiikka (_myyntilogiikka.yaml). */
const CommonFile = z.object({ hinnoittelu: PricingSchema, puu: z.array(z.unknown()).min(1) }).strict();

/** Tuotetiedosto: kulmat pakollisia, hinnoittelu ja puu korvaavat yhteisen logiikan kentät. */
const ProductFile = z
  .object({
    tuote: z.unknown(),
    kulmat: z.unknown(),
    hinnoittelu: z.record(z.string(), z.unknown()).optional(),
    ostajat: z.unknown().optional(),
    puu: z.unknown().optional(),
  })
  .strict();

export type Condition = z.infer<typeof ConditionSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export type Pricing = z.infer<typeof PricingSchema>;
export type BuyerTuning = z.infer<typeof BuyerTuningSchema>;
export type Playbook = z.infer<typeof PlaybookSchema>;

export function playbookDir(dir = contentDir()): string {
  return join(dir, "myyntipuut");
}

function readYaml<S extends z.ZodType>(file: string, schema: S): z.output<S> {
  let data: unknown;
  try {
    data = parse(readFileSync(file, "utf8"));
  } catch (err) {
    throw new ContentError(`Myyntipuuta ${file} ei voitu lukea: ${err instanceof Error ? err.message : String(err)}`);
  }
  return check(file, data, schema);
}

function check<S extends z.ZodType>(file: string, data: unknown, schema: S): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join(".") || "(juuri)"}: ${i.message}`).join("\n");
    throw new ContentError(`Virheellinen myyntipuu ${file}:\n${problems}`);
  }
  return result.data;
}

/** Lukee yhteisen myyntilogiikan (_myyntilogiikka.yaml). */
function loadCommon(dir: string): z.output<typeof CommonFile> {
  return readYaml(join(playbookDir(dir), "_myyntilogiikka.yaml"), CommonFile);
}

/**
 * Lukee tuotteen myyntipuun: yhteinen logiikka + tuotteen tiedosto. Tuotteen hinnoittelu korvaa
 * yhteisen kenttä kerrallaan, ja tuotteen oma puu korvaa yhteisen kokonaan.
 * Palauttaa null, jos tuotteella ei ole tiedostoa.
 */
export function loadPlaybook(productId: string, dir = contentDir()): Playbook | null {
  const file = join(playbookDir(dir), `${productId}.yaml`);
  if (!existsSync(file)) return null;
  const common = loadCommon(dir);
  const own = readYaml(file, ProductFile);
  const merged = {
    tuote: own.tuote,
    kulmat: own.kulmat,
    hinnoittelu: { ...common.hinnoittelu, ...own.hinnoittelu },
    ostajat: own.ostajat ?? {},
    puu: own.puu ?? common.puu,
  };
  const pb = check(file, merged, PlaybookSchema);
  if (pb.tuote !== productId) throw new ContentError(`Myyntipuun ${file} tuote on "${pb.tuote}", odotettiin "${productId}".`);
  return pb;
}

/** Lukee kaikkia tuotteita koskevat ostajasäädöt (_ostajat.yaml). */
export function loadBuyerTunings(dir = contentDir()): Record<string, BuyerTuning> {
  const file = join(playbookDir(dir), "_ostajat.yaml");
  return existsSync(file) ? readYaml(file, BuyersFile).ostajat : {};
}
