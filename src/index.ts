import "dotenv/config";
import express from "express";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { ask, embbed, streamAnswer } from "./lib/openai";
import cors from "cors";
import { insertDocuments, matchDocuments } from "./lib/superbase";

const app = express();

const CHUNK_SIZE = 2000; // Define the chunk size for splitting the text
const CHUNK_OVERLAP = 300; // Define the overlap size for splitting the text

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatRquest = {
  message: string;
  history: ChatMessage[];
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
}); // Limit file size to 10MB

app.use(cors()); // Enable CORS for all routes
app.use(express.json()); // Parse JSON request bodies
app.post("/ingest", upload.single("file"), async (req, res) => {
  try {
    if (!req?.file) {
      res.status(500).json({ error: "Upload a file" });
      return;
    }

    console.log("file", req.file.mimetype);

    if (req.file.mimetype !== "application/pdf") {
      res.status(400).json({ error: "Only PDF files are accepted" });
      return;
    }

    const parsedPdf = new PDFParse({
      data: new Uint8Array(req.file.buffer),
    });

    const textOutput = await parsedPdf.getText();

    if (!textOutput.text.trim()) {
      return res.status(400).json({ error: "No text found in the PDF file" });
    }

    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: CHUNK_SIZE,
      chunkOverlap: CHUNK_OVERLAP,
    });

    const chunks = await splitter.splitText(textOutput.text);
    const embeddings = await embbed(chunks);

    const source = req.file.originalname;

    // await deleteBySource(source);

    const rows = chunks.map((content, index) => ({
      content,
      metadata: { source, chunk_index: index },
      embedding: embeddings[index],
    }));

    await insertDocuments(rows);

    return res
      .status(200)
      .json({ message: "file sended", source, chunks: rows.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/ingest/text", express.json(), async (req, res) => {
  try {
    const { text, source } = req.body;

    if (!text || !source) {
      return res.status(400).json({ error: "Text and source are required" });
    }

    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: CHUNK_SIZE,
      chunkOverlap: CHUNK_OVERLAP,
    });

    const chunks = await splitter.splitText(text);
    const embeddings = await embbed(chunks);

    // await deleteBySource(source);

    const rows = chunks.map((content, index) => ({
      content,
      metadata: { source, chunk_index: index },
      embedding: embeddings[index],
    }));

    await insertDocuments(rows);

    return res
      .status(200)
      .json({ message: "text sended", source, chunks: rows.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/chat", async (req, res) => {
  try {
    const { message, history } = req.body as ChatRquest;
    if (message.trim() === "") {
      return res.status(400).json({ error: "Message is required" });
    }

    const [queryEmbedding] = await embbed([message]);
    const matches = await matchDocuments(queryEmbedding, 10);

    const contextChunks = matches.map((match: any) => match.content);
    const context =
      contextChunks.length > 0
        ? contextChunks.join("\n\n")
        : "(No matching passages were found in the documents)";

    const messages: ChatMessage[] = [
      ...history,
      {
        role: "user",
        content: `Context:\n${context}\n\nQuestion: ${message}`,
      },
    ];

    const answer = await ask(messages);

    if (!answer.trim()) {
      return res.status(200).json({ answer: "I don't know" });
    }

    return res.status(200).json({ answer });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/chat/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const { message, history } = req.body as ChatRquest;
    if (message.trim() === "") {
      return res.status(400).json({ error: "Message is required" });
    }

    const [queryEmbedding] = await embbed([message]);
    const matches = await matchDocuments(queryEmbedding, 10);

    const contextChunks = matches.map((match: any) => match.content);
    const context =
      contextChunks.length > 0
        ? contextChunks.join("\n\n")
        : "(No matching passages were found in the documents)";

    const messages: ChatMessage[] = [
      ...history,
      {
        role: "user",
        content: `Context:\n${context}\n\nQuestion: ${message}`,
      },
    ];

    const stream = await streamAnswer(messages);

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content;

      if (token) {
        res.write(`data: ${JSON.stringify({ token })}\n\n`);
      }
    }
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err: any) {
    res.write(
      `data: ${JSON.stringify({ error: "The answer stream failed." })}\n\n`,
    );
    res.end();
  }
});

app.listen(4000, () => {
  console.log("Server is running on port 4000");
});
