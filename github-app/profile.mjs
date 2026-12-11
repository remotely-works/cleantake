export const profile = {
  theme: "light", width: 1920, height: 1080,
  narrator: "River", voice: "SAz9YHcvj6GT2YYXdXww", language: "en", music: false,
};

export const planning = { provider: "ai-api-sub-bridge", model: "claude-opus-5-5", reasoningEffort: "medium" };
export const fallbackPlanning = { provider: "openrouter", model: "anthropic/claude-opus-5.5", reasoningEffort: "medium" };

// Invalidate pre-shot plans and videos when the rendering contract changes.
export const filmVersion = "video-requests-v14";
