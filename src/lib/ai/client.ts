import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
export const webSearchEnabled = () => (process.env.ANTHROPIC_WEB_SEARCH ?? "on").toLowerCase() !== "off";

let client: Anthropic | null = null;
export function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}
