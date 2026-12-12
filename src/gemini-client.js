import { GoogleGenAI } from '@google/genai';
import { createGeminiChunkAnalyzer } from './gemini-adapter.js';
import { getGeminiConfig } from './gemini-config.js';

function createClient({ projectId, location }) {
  return new GoogleGenAI({ vertexai: true, project: projectId, location });
}

export function createGeminiClient(env = process.env) {
  return createClient(getGeminiConfig(env));
}

export function createGeminiAnalyzer(env = process.env) {
  const config = getGeminiConfig(env);
  return createGeminiChunkAnalyzer(createClient(config), config);
}
