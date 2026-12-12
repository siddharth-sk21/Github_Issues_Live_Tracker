export class GeminiConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiConfigurationError';
  }
}

export function getGeminiConfig(env = process.env) {
  const [projectId, location, model] = [
    env.GOOGLE_CLOUD_PROJECT, env.GOOGLE_CLOUD_LOCATION, env.GEMINI_MODEL,
  ];
  if (![projectId, location, model].every((value) => typeof value === 'string' && value.trim())) {
    throw new GeminiConfigurationError('Google Cloud project, location, and Gemini model are required.');
  }
  if (env.GEMINI_ZDR_CONFIRMED !== 'true' || env.GEMINI_CACHING_DISABLED !== 'true') {
    throw new GeminiConfigurationError('Gemini requires confirmed ZDR and disabled caching.');
  }
  return { projectId: projectId.trim(), location: location.trim(), model: model.trim() };
}
