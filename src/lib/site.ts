import { mediaVersion } from "../data/media-manifest";

export const site = {
  name: "MÁLA Photography Studio",
  wordmark: "MÁLA",
  owner: "Joswa Mahinay",
  city: "City of San Jose del Monte, Bulacan",
  booking: "Taking date inquiries",
  phoneDisplay: "0925-491-2493",
  phoneIntl: "639254912493",
  emailUser: "mahinayjoswa1",
  emailDomain: "gmail.com",
  whatsapp: "https://wa.me/639254912493",
  facebook: "https://www.facebook.com/profile.php?id=61555774746401",
  facebookPhotos: "https://www.facebook.com/profile.php?id=61555774746401&sk=photos",
  coreMemories: "https://www.facebook.com/profile.php?id=61596934271101",
  facebookReviews: "https://www.facebook.com/profile.php?id=61555774746401&sk=reviews",
  messenger: "https://m.me/61555774746401",
  instagram: "https://www.instagram.com/jm_joswamahinay/",
  tiktok: "https://www.tiktok.com/@creatorscut15013",
} as const;

/** Base-path safe URL for anything served from public/. */
export const url = (path: string) =>
  `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}${path.startsWith("/media/") ? `?v=${mediaVersion}` : ""}`;
