

export const getCampaignMessageText = (campaign) => {
  if (!campaign) return "";

  const templateContent = campaign.template?.content;

  // No template selected -> keep the old behaviour
  if (!templateContent) {
    return campaign.messageContent || "";
  }

  return templateContent
    .replace(/\{\{\s*1\s*\}\}/g, "[Customer Name]")
    .replace(/\{\{\s*2\s*\}\}/g, campaign.messageContent || "{{2}}");
};