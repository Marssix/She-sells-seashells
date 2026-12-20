/** Speksin openspec/specs/buyer-ai skenaariot: kieltäytyminen, historia ja varamalli (Claude korvattu valeella). */
import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { BuyerUnavailableError, ClaudeBuyer, cleanReply } from "../src/ai/buyer.js";
import type { AiConfig } from "../src/config.js";
import { personas } from "../src/content/personas.js";
import { products } from "../src/content/products.js";
import { createGame } from "../src/game/engine.js";
import type { BuyerDecision } from "../src/game/types.js";

const persona = personas[0]!;
const product = products[0]!;
const state = createGame(persona, product, "u1");

const ok: BuyerDecision = {
  seller_asked_price_eur: null,
  interest_delta: 5,
  suspicion_delta: 0,
  weakness_triggered: false,
  action: "continue",
  price_eur: null,
  emotion: "interested",
  reply: "Kerro lisää.",
};

type Request = { model: string; betas?: string[]; system: { cache_control?: unknown }[]; messages: { role: string; content: string }[] };
type Reply = { stop_reason: string; parsed_output: BuyerDecision | null } | Error;

/** Vale-Anthropic: palauttaa annetut vastaukset järjestyksessä ja tallentaa pyynnöt. */
function fakeClient(replies: Reply[]) {
  const requests: Request[] = [];
  const client = {
    beta: {
      messages: {
        parse: async (req: Request) => {
          requests.push({ model: req.model, betas: req.betas, system: req.system, messages: [...req.messages] });
          const next = replies.shift() ?? { stop_reason: "end_turn", parsed_output: ok };
          if (next instanceof Error) throw next;
          return next;
        },
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
}

const config = (model = "claude-opus-5-5"): AiConfig => ({ ANTHROPIC_MODEL: model, ANTHROPIC_EFFORT: "low" });

describe("ostajan repliikin siivous", () => {
  it("poistaa mallin jättämät tagit ja tyhjästä tulee hämmentynyt repliikki", async () => {
    expect(cleanReply("Kahden vuoron päästä lähden.</reply>")).toBe("Kahden vuoron päästä lähden.");
    expect(cleanReply("<reply> Hei </reply>")).toBe("Hei");
    expect(cleanReply("Kolme < neljä, ei tagi.")).toBe("Kolme < neljä, ei tagi.");
    const { client } = fakeClient([{ stop_reason: "end_turn", parsed_output: { ...ok, reply: "Ostan.</reply>" } }, { stop_reason: "end_turn", parsed_output: { ...ok, reply: "</reply>" } }]);
    const buyer = new ClaudeBuyer(client, config(), persona, product);
    expect((await buyer.respond(state, "Hei!")).reply).toBe("Ostan.");
    expect((await buyer.respond(state, "No?")).reply).toMatch(/En ihan pysynyt kärryillä/);
  });
});

describe("ClaudeBuyer", () => {
  it("onnistunut vuoro lisätään historiaan ja myyjän puhe kulkee tagien sisällä", async () => {
    const { client, requests } = fakeClient([]);
    const buyer = new ClaudeBuyer(client, config(), persona, product);
    expect(await buyer.respond(state, "Hei!")).toEqual(ok);
    await buyer.respond(state, "Ostatko?");
    expect(requests[0]!.messages).toHaveLength(1);
    expect(requests[1]!.messages).toHaveLength(3);
    expect(requests[1]!.messages[1]).toEqual({ role: "assistant", content: JSON.stringify(ok) });
    expect(requests[1]!.messages[2]!.content).toContain("<myyjan_puhe>Ostatko?</myyjan_puhe>");
  });

  it("kieltäytyminen antaa hämmentyneen vastauksen eikä sotke historiaa", async () => {
    const { client, requests } = fakeClient([{ stop_reason: "refusal", parsed_output: null }]);
    const buyer = new ClaudeBuyer(client, config(), persona, product);
    const d = await buyer.respond(state, "Hei!");
    expect(d).toMatchObject({ action: "continue", emotion: "confused", suspicion_delta: 5 });
    await buyer.respond(state, "Uudestaan");
    expect(requests[1]!.messages).toHaveLength(1);
  });

  it("max_tokens-katkaisu käsitellään kuten kieltäytyminen", async () => {
    const { client } = fakeClient([{ stop_reason: "max_tokens", parsed_output: null }]);
    const d = await new ClaudeBuyer(client, config(), persona, product).respond(state, "Hei!");
    expect(d.emotion).toBe("confused");
  });

  it("API-virhe muuttuu BuyerUnavailableErroriksi eikä lisää historiaan mitään", async () => {
    const { client, requests } = fakeClient([new Error("verkko poikki")]);
    const buyer = new ClaudeBuyer(client, config(), persona, product);
    await expect(buyer.respond(state, "Hei!")).rejects.toBeInstanceOf(BuyerUnavailableError);
    await buyer.respond(state, "Uudestaan");
    expect(requests[1]!.messages).toHaveLength(1);
  });

  it("järjestelmäprompti välimuistiin ja varamalli vain sitä tukeville malleille", async () => {
    const opus = fakeClient([]);
    await new ClaudeBuyer(opus.client, config("claude-opus-5-5"), persona, product).respond(state, "Hei!");
    expect(opus.requests[0]!.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(opus.requests[0]!.system[0]!.cache_control).toEqual({ type: "ephemeral" });

    const haiku = fakeClient([]);
    await new ClaudeBuyer(haiku.client, config("claude-haiku-5-5"), persona, product).respond(state, "Hei!");
    expect(haiku.requests[0]!.betas).toBeUndefined();
  });
});
