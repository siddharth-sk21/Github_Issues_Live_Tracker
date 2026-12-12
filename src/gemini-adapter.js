import {
  buildGeminiCommentRequest,
  GEMINI_RESPONSE_SCHEMA,
} from './gemini-contract.js';

export function createGeminiChunkAnalyzer(client, { model }) {
  if (typeof client?.models?.generateContent !== 'function' || !model?.trim()) {
    throw new TypeError('A Gemini SDK client and model are required.');
  }
  return async function analyzeChunk(comments) {
    const request = buildGeminiCommentRequest(comments);
    const response = await client.models.generateContent({
      model,
      contents: JSON.stringify(request.comments),
      config: {
        systemInstruction: request.instruction,
        responseMimeType: 'application/json',
        responseJsonSchema: GEMINI_RESPONSE_SCHEMA,
      },
    });
    try {
      return JSON.parse(response?.text);
    } catch {
      return null;
    }
  };
}
