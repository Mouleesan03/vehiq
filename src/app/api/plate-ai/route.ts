import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The session check happens in middleware (all /api/* routes need a valid session).

const PlateRead = z.object({
  plate: z
    .string()
    .describe("The number plate exactly as printed, letters and digits only with single spaces/hyphen, without the province code, e.g. 'BAB-1234' or '65-1234'. Empty if no plate is readable."),
  confident: z.boolean().describe("true only if every character is clearly readable"),
});

const PROMPT = `You read vehicle number plates for a repair shop in Sri Lanka.
Read the number plate in this photo. Sri Lankan plates look like "WP BAB-1234" (province code, 2–3 letters, 4 digits), "CAB-1234", or old numeric "65-1234". The province code may be printed small or on a separate line.
Return the plate WITHOUT the province code (WP, CP, SP, NP, EP, NW, NC, UP, SG), e.g. "WP BAB-1234" → "BAB-1234". Copy the other characters exactly as printed. Do not guess hidden or blurred characters: if the plate is not fully readable, set confident to false; if there is no plate, return an empty plate.`;

let client: Anthropic | null = null;

export async function GET() {
  return Response.json({ enabled: !!process.env.ANTHROPIC_API_KEY });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "AI plate reading is not set up" }, { status: 501 });
  }
  const body = (await req.json().catch(() => null)) as { image?: string } | null;
  const image = body?.image?.replace(/^data:image\/jpeg;base64,/, "");
  if (!image || image.length > 2_000_000) {
    return Response.json({ error: "Bad image" }, { status: 400 });
  }

  client ??= new Anthropic();
  try {
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(PlateRead) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) {
      return Response.json({ plate: "", confident: false });
    }
    return Response.json(res.parsed_output, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Busy, try again" }, { status: 429 });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("plate-ai: invalid ANTHROPIC_API_KEY");
      return Response.json({ error: "AI plate reading is not set up" }, { status: 501 });
    }
    console.error("plate-ai:", error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : error);
    return Response.json({ error: "AI read failed" }, { status: 502 });
  }
}
