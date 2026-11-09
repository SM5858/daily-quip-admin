export type LlmProvider = {
  id: string;
  slug: string;
  name: string;
  base_url: string;
  enabled: boolean;
  notes: string | null;
  created_at: string;
};

export type LlmModel = {
  id: string;
  provider_id: string;
  model_id: string;
  label: string;
  /** Text models write captions; image models are for the prompt chain tool. */
  modality: "text" | "image";
  enabled: boolean;
  is_default: boolean;
  sort_order: number;
  notes: string | null;
};

export type PromptChain = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /**
   * 'caption' chains are the ones this page is about: their steps are joined
   * into one prompt. 'pipeline' chains run their steps in sequence and are
   * built in the prompt chain tool.
   */
  kind: "caption" | "pipeline";
  mix_weight: number;
  enabled: boolean;
};

export type PromptChainStep = {
  id: string;
  chain_id: string;
  position: number;
  label: string;
  template: string;
  enabled: boolean;
};

export type GenerationExample = {
  id: string;
  chain_id: string | null;
  input: string;
  output: string;
  enabled: boolean;
  sort_order: number;
};

export type Term = {
  id: string;
  term: string;
  definition: string | null;
  kind: "flavor" | "banned";
  enabled: boolean;
};

export type GenerationRequest = {
  id: string;
  user_id: string | null;
  daily_prompt_id: number | null;
  chain_id: string | null;
  topic: string;
  user_input: string | null;
  prompt: string;
  status: "ok" | "error";
  latency_ms: number | null;
  generation_id: string | null;
  error_message: string | null;
  created_at: string;
};

export type LlmResponse = {
  id: string;
  request_id: string;
  attempt: number;
  model_id: string;
  http_status: number | null;
  finish_reason: string | null;
  output_text: string | null;
  error_message: string | null;
  latency_ms: number | null;
};

export type AllowedDomain = {
  id: string;
  domain: string;
  note: string | null;
  enabled: boolean;
};

export type WhitelistedEmail = {
  id: string;
  email: string;
  note: string | null;
  enabled: boolean;
};

export type StoredImage = {
  name: string;
  path: string;
  url: string;
  size: number | null;
  updatedAt: string | null;
  owner: string | null;
};
