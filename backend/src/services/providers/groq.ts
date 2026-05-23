import Groq from 'groq-sdk';
import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

let cooldownUntil = 0;

export class GroqProvider implements LLMProvider {
  name = 'groq';
  private client: Groq;

  constructor() {
    this.client = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    });
  }

  private sanitizeError(e: any): string {
    const message = e.message || String(e);
    return message.replace(/gsk_[a-zA-Z0-9]+/gi, '[REDACTED_GROQ_KEY]');
  }

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    if (Date.now() < cooldownUntil) {
      return '';
    }

    let retries = 0;
    const maxRetries = 2;

    while (retries <= maxRetries) {
      try {
        const request = {
          messages,
          model: options?.model || 'llama-3.3-70b-versatile',
          temperature: options?.temperature ?? 0.3,
          ...(options?.json ? { response_format: { type: 'json_object' as const } } : {}),
        };

        const completion = await this.client.chat.completions.create(request);

        return completion.choices[0]?.message?.content || '';
      } catch (e: any) {
        const sanitized = this.sanitizeError(e);
        console.error('[Groq Provider] Error:', sanitized);

        if (e.status === 429 || sanitized.includes('429')) {
          cooldownUntil = Date.now() + 30000; // 30s cooldown for Groq
          return '';
        }

        retries++;
        if (retries <= maxRetries) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 1000));
        }
      }
    }
    return '';
  }
}
