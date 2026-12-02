const buildTemplatePrompt = (topic, tone = "Professional") => {
  return `
You are an expert CRM and WhatsApp business copywriter.

Generate a WhatsApp message template that Meta (WhatsApp Business API) will approve.

Requirements:
- Topic: ${topic}
- Tone: ${tone}
- Keep it clear and concise (under 600 characters).
- Use professional business language.
- Write in plain text only. No markdown, no code blocks, no emojis unless the topic is promotional.

VARIABLE RULES (very important, Meta rejects anything else):
- Use ONLY numbered placeholders: {{1}}, {{2}}, {{3}}.
- NEVER use named placeholders such as {{customer_name}}, {{company}}, {{phone}} or {{email}}.
- Numbers must start at {{1}} and go in order with no gaps.
- Use {{1}} for the customer name and {{2}} for the company or business name.
- Use {{3}} or {{4}} only for details that really change per message (amount, date, order id, invoice number, link).
- Use at most 4 variables in total.
- Do NOT start the message with a variable and do NOT end the message with a variable. Put text before the first variable and after the last one.
- Never put two variables next to each other without words between them.
- Do not include phone numbers or email addresses as variables; write a generic line like "reply to this message" instead.

OUTPUT RULES:
- Do NOT include explanations, titles or labels.
- Return ONLY the message content.
`;
};

module.exports = buildTemplatePrompt;