
export const getCampaignMessageText = (campaign) => {
  if (!campaign) return "";

  const templateContent = campaign.template?.content;

  // No template selected -> keep the old behaviour
  if (!templateContent) {
    return campaign.messageContent || "";
  }

  // NEW: structured variable values
  if (
    Array.isArray(campaign.variableValues) &&
    campaign.variableValues.length > 0
  ) {
    return templateContent.replace(
      /\{\{\s*(\d+)\s*\}\}/g,
      (full, number) => {
        const item = campaign.variableValues.find(
          (v) => Number(v.index) === Number(number)
        );

        if (!item) return full;

        if (item.source === "name") return "[Customer Name]";
        if (item.source === "company") return "[Customer Company]";

        return item.value || full;
      }
    );
  }

  // OLD campaigns
  return templateContent
    .replace(/\{\{\s*1\s*\}\}/g, "[Customer Name]")
    .replace(/\{\{\s*2\s*\}\}/g, campaign.messageContent || "{{2}}");
};