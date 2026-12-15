import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/aiSecrets";

export type Provider = "anthropic" | "openai";
export const PROVIDERS: Provider[] = ["anthropic", "openai"];

const field = { anthropic: "anthropicKey", openai: "openaiKey" } as const;

export type AiKeys = Partial<Record<Provider, string>>;

export async function loadAiKeys(): Promise<{ keys: AiKeys; defaultModel: string | null; broken: Provider[] }> {
  const row = await prisma.aiSettings.findUnique({ where: { id: 1 } });
  const keys: AiKeys = {};
  const broken: Provider[] = [];
  for (const provider of PROVIDERS) {
    const stored = row?.[field[provider]];
    if (!stored) continue;
    const plain = decryptSecret(stored);
    if (plain) keys[provider] = plain;
    else broken.push(provider);
  }
  return { keys, defaultModel: row?.defaultModel ?? null, broken };
}

// 給後台顯示：只回傳是否已設定與末四碼，不回傳金鑰。
export async function describeAiSettings() {
  const { keys, defaultModel, broken } = await loadAiKeys();
  const providers = Object.fromEntries(PROVIDERS.map((p) => [p, {
    configured: !!keys[p],
    hint: keys[p] ? `…${keys[p]!.slice(-4)}` : null,
    unreadable: broken.includes(p),
  }])) as Record<Provider, { configured: boolean; hint: string | null; unreadable: boolean }>;
  return { providers, defaultModel };
}

export async function saveAiSettings(
  update: { anthropicKey?: string | null; openaiKey?: string | null; defaultModel?: string | null },
  userId: string,
) {
  const data: Record<string, string | null> = { updatedById: userId };
  for (const provider of PROVIDERS) {
    const value = update[field[provider]];
    if (value === undefined) continue;
    data[field[provider]] = value ? encryptSecret(value) : null;
  }
  if (update.defaultModel !== undefined) data.defaultModel = update.defaultModel || null;
  await prisma.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
}
