/**
 * Lays out one card per request from stdin (a JSON list) and prints how
 * many: `cards.test.ts` runs it in a process of its own, which a text the
 * engine never returns from cannot hang.
 */
import type { ShareCardRequest } from "@bd/ports";
import { cardSvg } from "../src/cards/layout.ts";
import { parseCard } from "../src/cards/request.ts";
import { engine } from "../src/local/cards.ts";

const requests = JSON.parse(await Bun.stdin.text()) as ShareCardRequest[];
const made = await engine();
for (const request of requests) await cardSvg(made, parseCard(request));
console.log(requests.length);
