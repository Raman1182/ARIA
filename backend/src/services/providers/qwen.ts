import OpenAI from "openai";
import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

export class QwenUnturfProvider implements LLMProvider {
  name = 'qwen-unturf';
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      baseURL: "https://qwen.ai.unturf.com/v1",
      apiKey: "dummy-api-key"
    });
  }

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    try {
      const request = {
        model: options?.model || "hf.co/unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF:Q4_K_M",
        messages: messages.map(m => ({
          role: m.role,
          content: m.content
        })),
        temperature: options?.temperature ?? 0.1,
        stream: false
      };
      const response: any = await this.client.chat.completions.create({
        ...request,
        ...(options?.json ? { response_format: { type: 'json_object' as const } } : {})
      });

      return response.choices[0]?.message?.content || '';
    } catch (e: any) {
      console.error('[Qwen Unturf Provider] Error:', e.message || 'Connection failed');
      return '';
    }
  }
}
