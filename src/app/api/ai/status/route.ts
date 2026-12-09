import { ok } from "@/lib/api";
import { aiConfigured, aiModel, webSearchEnabled } from "@/lib/ai/client";

export async function GET() {
  return ok({ configured: aiConfigured(), model: aiConfigured() ? aiModel() : null, webSearch: webSearchEnabled() });
}
