const { GoogleGenAI } = require("@google/genai");
const buildCampaignPrompt = require("../utils/promptBuilder");
const buildTemplatePrompt = require("../utils/templatePromptBuilder");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const generateCampaign = async (userPrompt) => {
  try {
    const prompt = buildCampaignPrompt(userPrompt);

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    let text = response.text;

    // Remove markdown code blocks if Gemini returns them
    text = text.replace(/```json/g, "").replace(/```/g, "").trim();

    const campaign = JSON.parse(text);

    return campaign;
  } catch (error) {
    console.error("Gemini Service Error:", error);

    throw new Error("Failed to generate AI campaign.");
  }
};

// Meta only accepts numbered placeholders ({{1}}, {{2}} ...).
// If the AI still returns named ones ({{customer_name}}), convert them,
// renumber in order of first appearance, and fix start/end variables.
const toMetaPlaceholders = (text) => {
  const order = new Map();

  let out = String(text || "")
    .replace(/```[a-z]*/gi, "")
    .replace(/```/g, "")
    .trim()
    .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (full, name) => {
      const key = name.toLowerCase();

      if (!order.has(key)) order.set(key, order.size + 1);

      return `{{${order.get(key)}}}`;
    });

  // Meta does not allow a message to start or end with a variable
  if (/^\{\{\d+\}\}/.test(out)) out = `Hello ${out}`;
  if (/\{\{\d+\}\}$/.test(out)) out = `${out}.`;

  return out;
};

const generateTemplate = async (
  topic,
  tone = "Professional"
) => {
  try {
    const prompt = buildTemplatePrompt(
      topic,
      tone
    );

    const response =
      await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

    return toMetaPlaceholders(response.text);
  } catch (error) {
    console.error(
      "Gemini Template Error:",
      error
    );

    throw new Error(
      "Failed to generate AI template."
    );
  }
};

module.exports = {
  generateCampaign,
  generateTemplate,
};