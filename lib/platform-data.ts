import { createClient } from "@/lib/supabase/server";
import type {
  AllowedDomain,
  GenerationExample,
  GenerationRequest,
  LlmModel,
  LlmProvider,
  LlmResponse,
  PromptChain,
  PromptChainStep,
  StoredImage,
  Term,
  WhitelistedEmail,
} from "@/lib/platform-types";

export async function getProviders(): Promise<LlmProvider[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("llm_providers")
    .select("id, slug, name, base_url, enabled, notes, created_at")
    .order("name")
    .returns<LlmProvider[]>();
  return data ?? [];
}

export async function getModels(): Promise<LlmModel[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("llm_models")
    .select(
      "id, provider_id, model_id, label, modality, enabled, is_default, sort_order, notes"
    )
    .order("modality")
    .order("sort_order")
    .returns<LlmModel[]>();
  return data ?? [];
}

export async function getChains(): Promise<PromptChain[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("prompt_chains")
    .select("id, slug, name, description, kind, mix_weight, enabled")
    // Caption chains only. A pipeline chain is never picked to write a caption,
    // so showing it in the mix would be misleading; it is managed in the
    // prompt chain tool instead.
    .eq("kind", "caption")
    .order("name")
    .returns<PromptChain[]>();
  return data ?? [];
}

export async function getChainSteps(): Promise<PromptChainStep[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("prompt_chain_steps")
    .select("id, chain_id, position, label, template, enabled")
    .order("position")
    .returns<PromptChainStep[]>();
  return data ?? [];
}

export async function getExamples(): Promise<GenerationExample[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("generation_examples")
    .select("id, chain_id, input, output, enabled, sort_order")
    .order("sort_order")
    .returns<GenerationExample[]>();
  return data ?? [];
}

export async function getTerms(): Promise<Term[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("terms")
    .select("id, term, definition, kind, enabled")
    .order("term")
    .returns<Term[]>();
  return data ?? [];
}

export async function getRequests(): Promise<GenerationRequest[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("generation_requests")
    .select(
      "id, user_id, daily_prompt_id, chain_id, topic, user_input, prompt, status, latency_ms, generation_id, error_message, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<GenerationRequest[]>();
  return data ?? [];
}

export async function getResponses(): Promise<LlmResponse[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("llm_responses")
    .select(
      "id, request_id, attempt, model_id, http_status, finish_reason, output_text, error_message, latency_ms"
    )
    .order("attempt")
    .limit(600)
    .returns<LlmResponse[]>();
  return data ?? [];
}

export async function getDomains(): Promise<AllowedDomain[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("allowed_signup_domains")
    .select("id, domain, note, enabled")
    .order("domain")
    .returns<AllowedDomain[]>();
  return data ?? [];
}

export async function getWhitelist(): Promise<WhitelistedEmail[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("whitelisted_emails")
    .select("id, email, note, enabled")
    .order("email")
    .returns<WhitelistedEmail[]>();
  return data ?? [];
}

export async function getSetting(key: string): Promise<unknown> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle<{ value: unknown }>();
  return data?.value;
}

/** Files in the public `avatars` bucket, newest first. */
export async function getImages(): Promise<StoredImage[]> {
  const supabase = await createClient();

  // Avatars live in a folder named after the owner's user id.
  const { data: folders } = await supabase.storage.from("avatars").list("", {
    limit: 100,
  });

  const images: StoredImage[] = [];

  for (const folder of folders ?? []) {
    // A real file at the root has metadata; a folder does not.
    if (folder.metadata) continue;

    const { data: files } = await supabase.storage
      .from("avatars")
      .list(folder.name, { limit: 100, sortBy: { column: "name", order: "desc" } });

    for (const file of files ?? []) {
      const path = `${folder.name}/${file.name}`;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      images.push({
        name: file.name,
        path,
        url: data.publicUrl,
        size: (file.metadata?.size as number | undefined) ?? null,
        updatedAt: file.updated_at ?? file.created_at ?? null,
        owner: folder.name,
      });
    }
  }

  return images.sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")
  );
}
