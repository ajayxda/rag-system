import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ask, embbed } from "./lib/openai";
import { matchDocuments } from "./lib/superbase";

type CHAT_MESSAGE = {
    role: "system" | "user" | "assistant";
    content: string;
}

async function main() {
    const start = readline.createInterface({ input, output });

    console.log(`Rag chat- type exit for quit\n`);

    while (true) {
        const query = (await start.question("You: "));
        if (!query) continue
        if (query.toLowerCase() == "exit") break;
        const [queryEmbedding] = await embbed([query]);
        const matches = await matchDocuments(queryEmbedding, 10);

        const contextChunks = matches.map((match: any) => match.content);
        const context =
            contextChunks.length > 0
                ? contextChunks.join("\n\n")
                : "(No mathing passages were found in the documents";
        const messages: CHAT_MESSAGE[] =
            [
                {
                    role: "user",
                    content: `Context:\n${context}\n\nQuestion: ${query}`,
                }
            ];

        const answer = await ask(messages);
        if (!answer.trim) {
            console.log(`\nAI: I don't know\n`);
            continue;
        }
        const message: CHAT_MESSAGE = {
            role: "assistant",
            content: answer,
        }
        messages.push(message)
        console.log(`\nAI: ${answer}\n`);
    }

    start.close();
}


main().catch((err) => {
    console.error(err);
    process.exit(1);
});