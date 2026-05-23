import type { LLMProvider, ChatMessage, ProviderOptions } from './index.js';

export class GLMProvider implements LLMProvider {
  name = 'glm';

  async chat(messages: ChatMessage[], options?: ProviderOptions): Promise<string> {
    // Placeholder for GLM (Zhipu AI) integration
    console.warn('[GLM Provider] GLM not yet fully implemented.');
    return 'GLM response placeholder';
  }
}
