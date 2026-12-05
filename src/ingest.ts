import "dotenv/config";
import express from "express";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { embbed } from "./lib/openai";
import {  insertDocuments } from "./lib/superbase";

const app = express();

const CHUNK_SIZE = 2000; // Define the chunk size for splitting the text
const CHUNK_OVERLAP = 300; // Define the overlap size for splitting the text

const upload = multer({ storage: multer.memoryStorage() , limits: { fileSize: 10 * 1024 * 1024 } }); // Limit file size to 10MB

app.post("/ingest", upload.single("file"), async (req, res) => {
    try {
  
  if (!req?.file) {
    res.status(500).json({ error: "Upload a pdf file" });
    return;
  }

  if (req.file.mimetype !== "application/pdf") {
  res.status(400).json({ error: "Only PDF files are accepted" });
  return;
}

  const parsedPdf = new PDFParse({
    data: new Uint8Array(req.file.buffer),
  });

  const textOutput = await parsedPdf.getText();

  if (!textOutput.text.trim()) {
    res.status(500).json({ error: "No text found in the PDF file" });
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

  return res.status(200).json({ message: "file sended", source, chunks: rows.length });

   }
   catch(err:any) {
        res.status(500).json({error:err.message})
   }
});

app.listen(4000, () => {
  console.log("Server is running on port 4000");
});
