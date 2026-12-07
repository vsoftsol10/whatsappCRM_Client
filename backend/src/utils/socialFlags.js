
const facebookLinksInstagram = () =>
  String(process.env.FACEBOOK_LINK_INSTAGRAM || "").trim().toLowerCase() ===
  "true";

module.exports = { facebookLinksInstagram };