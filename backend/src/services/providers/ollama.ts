import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

export class OllamaProvider implements LLMProvider {
  name = 'ollama';
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.OLLAMA_BASE_URL || 'http://host.docker.internal:11434';
  }

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: options?.model || 'qwen2.5:7b',
          messages,
          stream: false,
          options: {
            temperature: options?.temperature ?? 0.1,
          },
          format: options?.json ? 'json' : undefined
        }),
      });

      const data = await response.json();
      return data.message?.content || '';
    } catch (e: any) {
      console.error('[Ollama Provider] Error:', e.message || 'Connection failed');
      return '';
    }
  }
}
