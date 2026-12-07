import { createClient } from "@supabase/supabase-js";
import { requireEnv } from "../utils/helper";



const supabaseUrl = requireEnv("SUPABASE_URL");
const supabaseKey = requireEnv("SUPABASE_KEY");

export const supabase = createClient(supabaseUrl, supabaseKey);

export async function deleteBySource(source: string): Promise<void> {
  const { error } = await supabase
    .from("documents")
    .delete()
    .contains("metadata", { source });
  if (error) {
    throw new Error(error.message);
  }
}

export async function insertDocuments(
  rows: { content: string; metadata: object; embedding: number[] }[],
): Promise<void> {
  const { error } = await supabase.from("documents").insert(rows);
  if (error) {
    throw new Error(error.message);
  }
}

export async function matchDocuments(queryEmbedding: number[], matchCount = 3) {
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: queryEmbedding,
    match_count: matchCount,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}
