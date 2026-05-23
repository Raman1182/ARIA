export interface ProviderOptions {
  model?: string;
  temperature?: number;
  json?: boolean;
  stream?: boolean;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMProvider {
  name: string;
  chat: (messages: ChatMessage[], options?: ProviderOptions) => Promise<string>;
}
