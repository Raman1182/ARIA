import OpenAI from "openai";
import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

export class HermesProvider implements LLMProvider {
  name = 'hermes';
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      baseURL: "https://hermes.ai.unturf.com/v1",
      apiKey: "dummy-api-key"
    });
  }

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    try {
      const request = {
        model: options?.model || "adamo1139/Hermes-3-Llama-3.1-8B-FP8-Dynamic",
        messages: messages.map(m => ({
          role: m.role,
          content: m.content
        })),
        temperature: options?.temperature ?? 0.3,
        stream: false
      };
      const response: any = await this.client.chat.completions.create({
        ...request,
        ...(options?.json ? { response_format: { type: 'json_object' as const } } : {})
      });

      return response.choices[0]?.message?.content || '';
    } catch (e: any) {
      console.error('[Hermes Provider] Error:', e.message || 'Connection failed');
      return '';
    }
  }
}
