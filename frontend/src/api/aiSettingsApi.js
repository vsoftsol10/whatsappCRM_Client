
import apiClient from "./apiClient";

// ==========================================
// GET AI SETTINGS
// Response: { settings, companyName }
// settings.aiAvailable = platform AI is configured
// ==========================================
export const getAiSettings = async () => {
  const response = await apiClient.get("/api/ai-settings");
  return response.data;
};

// ==========================================
// UPDATE AI SETTINGS
// payload: { isEnabled, businessProfile, systemPrompt, historyLimit }
// (systemPrompt = optional extra instructions)
// ==========================================
export const updateAiSettings = async (payload) => {
  const response = await apiClient.patch("/api/ai-settings", payload);
  return response.data;
};

// ==========================================
// TEST (works with unsaved values)
// payload: { message, businessProfile, systemPrompt }
// Response: { reply, latencyMs }
// ==========================================
export const testAiSettings = async (payload) => {
  const response = await apiClient.post("/api/ai-settings/test", payload);
  return response.data;
};