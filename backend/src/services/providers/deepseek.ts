import { OpenRouter } from "@openrouter/sdk";
import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

// Centralized cooldown to prevent 429 amplification
let cooldownUntil = 0;

export class DeepSeekProvider implements LLMProvider {
  name = 'deepseek';
  private client: OpenRouter;

  constructor() {
    this.client = new OpenRouter({
      apiKey: process.env.OPENROUTER_API_KEY || ''
    });
  }

  private sanitizeError(e: any): string {
    const message = e.message || String(e);
    // Redact Bearer tokens and potential API keys
    return message.replace(/Bearer\s+[a-zA-Z0-9-._~+/]+=*/gi, 'Bearer [REDACTED]')
                  .replace(/sk-or-v1-[a-zA-Z0-9]+/gi, '[REDACTED_KEY]');
  }

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    if (!process.env.OPENROUTER_API_KEY) {
      console.warn('[DeepSeek Provider] No OPENROUTER_API_KEY found.');
      return '';
    }

    if (Date.now() < cooldownUntil) {
      console.warn(`[DeepSeek Provider] Cooldown active. Skipping request. Remaining: ${Math.round((cooldownUntil - Date.now()) / 1000)}s`);
      return '';
    }

    let retries = 0;
    const maxRetries = 2;

    while (retries <= maxRetries) {
      try {
        const chatRequest = {
            model: options?.model || "deepseek/deepseek-v4-flash:free",
            messages: messages.map(m => ({
              role: m.role,
              content: m.content
            })),
            temperature: options?.temperature ?? 0.3,
            stream: false as const,
            ...(options?.json ? { responseFormat: { type: 'json_object' as const } } : {})
          };

        const response = await this.client.chat.send({ chatRequest });

        const data = response as any; 
        return data.choices?.[0]?.message?.content || '';
      } catch (e: any) {
        const sanitized = this.sanitizeError(e);
        console.error('[DeepSeek Provider] Error:', sanitized);

        if (e.statusCode === 429 || sanitized.includes('429')) {
          console.warn('[DeepSeek Provider] Rate limit hit. Activating global cooldown.');
          cooldownUntil = Date.now() + 60000; // 1 minute cooldown
          return ''; // Stop recursion
        }

        retries++;
        if (retries <= maxRetries) {
          const delay = Math.pow(2, retries) * 1000;
          console.log(`[DeepSeek Provider] Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    return '';
  }
}
