import OpenAI from "openai";

const EMBEDDING_MODEL = "text-embedding-3-small";
const CHAT_MODEL = "gpt-4o-mini";

const openAI = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function embbed(texts: string[]): Promise<number[][]> {
  const { data } = await openAI.embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
  });

  return data.map((item) => item.embedding);
}

export async function ask(
  messages: {
    role: "system" | "user" | "assistant";
    content: string;
  }[]
): Promise<string> {
 

  const { choices } = await openAI.chat.completions.create({
    model: CHAT_MODEL,
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content:
          "You are a helpful assistant." +
          'Answer user questions use context passages provided if required',
      },
      ...messages
    ],
  });

  return choices[0]?.message?.content ?? "";
}
