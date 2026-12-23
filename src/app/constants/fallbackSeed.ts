import type {
  LocalAlert,
  LocalArticle,
  LocalContact,
  LocalTriageConfig,
} from "../services/localDB";
import { initialData } from "../triage/initialData";
import { NATIONAL_EMERGENCY_NUMBER } from "./emergency";

/**
 * Compact Day-0 offline fallback dataset bundled inside the app shell.
 *
 * Used automatically by `selfRepair()` when IndexedDB is empty on a first-ever
 * offline open (or after storage eviction while offline). Replaced atomically
 * with live server data on the next successful Supabase sync.
 *
 * Contains verifiable general Philippine public health guidance
 * (DOH / Philippine Red Cross / WHO / NDRRMC) and real nationwide PH hotlines.
 */
const SEED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

export const FALLBACK_ARTICLES: LocalArticle[] = [
  {
    id: "seed-article-flood-safety",
    title: "Typhoon & Flood Safety: Avoiding Leptospirosis",
    category: "Prevention",
    status: "Published",
    created_at: SEED_TIMESTAMP,
    updated_at: SEED_TIMESTAMP,
    content:
      "Floodwater can carry leptospira bacteria and cause skin or waterborne infections.\n\n" +
      "1. Avoid wading in floodwater whenever possible, especially with open wounds or cuts.\n" +
      "2. If crossing floodwater is unavoidable, wear waterproof boots and wash feet and legs immediately with clean water and soap afterward.\n" +
      "3. Drink only safe, boiled, or sealed water. Boil drinking water for at least 2 minutes after reaching a rolling boil.\n" +
      "4. Seek medical consultation promptly if you develop fever, calf muscle pain, red eyes, or yellowing of the skin/eyes within days of flood exposure.\n\n" +
      "Reference: Department of Health (PH) & NDRRMC flood health advisories.",
  },
  {
    id: "seed-article-fever-dengue",
    title: "Fever & Dengue Warning Signs (DOH 5S Guide)",
    category: "Prevention",
    status: "Published",
    created_at: SEED_TIMESTAMP,
    updated_at: SEED_TIMESTAMP,
    content:
      "Dengue spreads through Aedes mosquitoes that breed in clean stagnant water.\n\n" +
      "Follow the 5S prevention steps:\n" +
      "1. Search and destroy breeding containers weekly.\n" +
      "2. Self-protection with long sleeves, screens, or repellent.\n" +
      "3. Seek early consultation for persistent fever.\n" +
      "4. Support community mosquito-control measures.\n" +
      "5. Sustain hydration with water or oral rehydration fluids.\n\n" +
      "Go to an emergency facility immediately for severe abdominal pain, persistent vomiting, bleeding gums or nose, drowsiness, or difficulty breathing. Avoid aspirin or ibuprofen unless prescribed.\n\n" +
      "Reference: Department of Health (PH) Dengue 5S public guidance.",
  },
  {
    id: "seed-article-ors",
    title: "Oral Rehydration Solution (ORS) for Diarrhea",
    category: "First Aid",
    status: "Published",
    created_at: SEED_TIMESTAMP,
    updated_at: SEED_TIMESTAMP,
    content:
      "Dehydration is the main danger during watery diarrhea or vomiting.\n\n" +
      "How to prepare: Dissolve 1 standard ORS packet in 1 liter of clean drinking water. Use within 24 hours. In an emergency without packets, mix 1 liter clean water with 6 level teaspoons sugar and 1/2 level teaspoon salt.\n\n" +
      "How to give: Offer small sips every 1 to 2 minutes using a cup and spoon after each loose stool. Continue breastfeeding infants.\n\n" +
      "Seek urgent medical care if the person cannot drink, vomits repeatedly, has sunken eyes, blood in stool, or becomes unusually drowsy.\n\n" +
      "Reference: WHO / DOH Oral Rehydration guidance.",
  },
  {
    id: "seed-article-bleeding-wounds",
    title: "Basic First Aid: Controlling Bleeding & Wounds",
    category: "First Aid",
    status: "Published",
    created_at: SEED_TIMESTAMP,
    updated_at: SEED_TIMESTAMP,
    content:
      "Heavy bleeding requires immediate pressure and emergency transport.\n\n" +
      "1. Press firmly and continuously directly on the wound with a clean cloth or sterile gauze.\n" +
      "2. Do not lift the first cloth to check. Add another layer on top if blood soaks through.\n" +
      "3. Do not pull out embedded objects; pad carefully around them.\n" +
      "4. For minor scrapes, wash hands first, rinse with clean running water, and cover with a clean dressing.\n\n" +
      "Call 911 or seek emergency care for uncontrolled bleeding, deep wounds, animal bites, or signs of infection (spreading redness, pus, or fever).\n\n" +
      "Reference: Philippine Red Cross & WHO Basic First Aid.",
  },
];

export const FALLBACK_CONTACTS: LocalContact[] = [
  {
    id: "seed-contact-911",
    name: "National Emergency Hotline",
    role: "Police, fire, and medical dispatch (24/7)",
    facility: "Unified 911 Philippines",
    phone: NATIONAL_EMERGENCY_NUMBER,
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-redcross",
    name: "Philippine Red Cross",
    role: "Ambulance, blood, and disaster response (24/7)",
    facility: "Philippine Red Cross Hotline",
    phone: "143",
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-ndrrmc",
    name: "NDRRMC Operations Center",
    role: "National disaster risk reduction and response (24/7)",
    facility: "NDRRMC",
    phone: "(02) 8911-5061",
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-doh",
    name: "DOH Public Health Hotline",
    role: "General public health inquiries",
    facility: "Department of Health",
    phone: "(02) 8651-7800",
    location: "Nationwide",
    status: "Active",
    type: "Government",
  },
  {
    id: "seed-contact-bfp",
    name: "Bureau of Fire Protection",
    role: "National fire suppression and rescue (24/7)",
    facility: "BFP National Headquarters",
    phone: "(02) 8426-0219",
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-ncmh",
    name: "NCMH Mental Health Crisis Hotline",
    role: "24/7 crisis support and mental health assistance",
    facility: "National Center for Mental Health",
    phone: "1553",
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-pcg",
    name: "Philippine Coast Guard (Flood & Rescue)",
    role: "Maritime, typhoon flood search and rescue (24/7)",
    facility: "Philippine Coast Guard Action Center",
    phone: "(02) 8527-8481",
    location: "Nationwide",
    status: "Active",
    type: "Emergency",
  },
  {
    id: "seed-contact-pgh-poison",
    name: "UP-PGH National Poison Management Center",
    role: "24/7 poisoning and toxic exposure emergency line",
    facility: "UP Philippine General Hospital",
    phone: "(02) 8524-1078",
    location: "Nationwide",
    status: "Active",
    type: "Hospital",
  },
];

export const FALLBACK_ALERTS: LocalAlert[] = [
  {
    id: "seed-alert-rainy-advisory",
    title: "Rainy Season & Flood Health Preparedness",
    description:
      "Avoid wading in floodwater to reduce leptospirosis risk, boil drinking water during service interruptions, and keep emergency numbers saved offline.",
    priority: "Medium",
    status: "Active",
    area: "Nationwide",
    source: "Public Health Reference (DOH / NDRRMC)",
    date: "2026-01-01",
    created_at: SEED_TIMESTAMP,
  },
];

export const FALLBACK_TRIAGE_CONFIG: LocalTriageConfig = {
  id: "seed-triage-default",
  data: initialData,
  updated_at: SEED_TIMESTAMP,
};

const FIL_FALLBACK_ARTICLES: Record<
  string,
  { title: string; category: string; content: string }
> = {
  "seed-article-flood-safety": {
    title: "Kaligtasan sa Bagyo at Baha: Pag-iwas sa Leptospirosis",
    category: "Pag-iwas",
    content:
      "Maaaring magdala ang tubig-baha ng bakteryang leptospira at magdulot ng impeksyon sa balat o tiyan.\n\n" +
      "1. Iwasang lumusong sa baha hangga't maaari, lalo na kung may bukas na sugat o galos.\n" +
      "2. Kung hindi maiwasang lumusong, magsuot ng bota at hugasan agad ang paa at binti gamit ang malinis na tubig at sabon.\n" +
      "3. Uminom lamang ng ligtas, pinakuluan, o selyadong tubig. Pakuluan ang inuming tubig nang hindi bababa sa 2 minuto matapos kumulo.\n" +
      "4. Magpatingin agad sa doktor o health center kung magkalagnat, sumakit ang binti, mamula ang mata, o manilaw ang balat matapos lumusong sa baha.\n\n" +
      "Sanggunian: Mga pampublikong gabay pangkalusugan ng DOH at NDRRMC.",
  },
  "seed-article-fever-dengue": {
    title: "Lagnat at Mga Babala ng Dengue (Gabay na 5S)",
    category: "Pag-iwas",
    content:
      "Kumakalat ang dengue sa pamamagitan ng lamok na Aedes na nangingitlog sa malinis at nakaimbak na tubig.\n\n" +
      "Sundin ang 5S laban sa dengue:\n" +
      "1. Search and destroy: Hanapin at linisin ang mga pinamumugaran ng lamok linggo-linggo.\n" +
      "2. Self-protection: Magsuot ng mahabang manggas, gumamit ng screen o mosquito repellent.\n" +
      "3. Seek early consultation: Magpatingin agad kung tuloy-tuloy ang lagnat.\n" +
      "4. Support community measures: Makiisa sa paglilinis ng paligid sa komunidad.\n" +
      "5. Sustain hydration: Uminom nang madalas ng malinis na tubig o ORS.\n\n" +
      "Pumunta agad sa emergency room kung may matinding sakit ng tiyan, paulit-ulit na pagsusuka, pagdurugo ng gilagid o ilong, matinding antok, o hirap sa paghinga. Iwasan ang aspirin o ibuprofen maliban kung inireseta.\n\n" +
      "Sanggunian: Pampublikong gabay na 5S ng DOH.",
  },
  "seed-article-ors": {
    title: "Oral Rehydration Solution (ORS) Para sa Pagtatae",
    category: "Pangunang Lunas",
    content:
      "Ang kakulangan ng tubig sa katawan (dehydration) ang pangunahing panganib kapag may matubig na pagtatae o pagsusuka.\n\n" +
      "Paano ihanda: Tunawin ang 1 pakete ng ORS sa 1 litrong malinis na inuming tubig. Ubusin sa loob ng 24 oras. Kung walang pakete sa emerhensya, haluin sa 1 litrong malinis na tubig ang 6 patag na kutsaritang asukal at 1/2 patag na kutsaritang asin.\n\n" +
      "Paano ipainom: Magbigay ng paunti-unting higop tuwing 1 hanggang 2 minuto gamit ang tasa at kutsara pagkatapos ng bawat pagdumi. Ipagpatuloy ang pagpapasuso sa sanggol.\n\n" +
      "Magpatingin agad sa klinika o ospital kung hindi makainom, sumusuka nang paulit-ulit, lubog ang mata, may dugo sa dumi, o labis na nanlalata.\n\n" +
      "Sanggunian: Gabay sa Oral Rehydration ng WHO at DOH.",
  },
  "seed-article-bleeding-wounds": {
    title: "Pangunang Lunas: Pagpigil sa Pagdurugo at Paglinis ng Sugat",
    category: "Pangunang Lunas",
    content:
      "Ang malakas na pagdurugo ay nangangailangan ng agarang pagdiin at pagdala sa ospital.\n\n" +
      "1. Diinan nang matatag at tuloy-tuloy ang sugat gamit ang malinis na tela o sterile gauze.\n" +
      "2. Huwag tanggalin ang unang tela upang silipin; patungan na lamang ng bagong malinis na tela kung tumagos ang dugo.\n" +
      "3. Huwag hugutin ang anumang bagay na nakabaon sa sugat; lagyan ng sapin sa paligid nito.\n" +
      "4. Para sa mababaw na gasgas, maghugas muna ng kamay, banlawan ng malinis na dumadaloy na tubig, at takpan ng malinis na benda.\n\n" +
      "Tumawag sa 911 o pumunta sa ospital kung hindi tumitigil ang pagdurugo, malalim ang sugat, kagat ng hayop, o may senyales ng impeksyon (pamumula, nana, o lagnat).\n\n" +
      "Sanggunian: Philippine Red Cross at WHO Basic First Aid.",
  },
};

const FIL_FALLBACK_ALERTS: Record<
  string,
  { title: string; description: string; area: string }
> = {
  "seed-alert-rainy-advisory": {
    title: "Paghahanda sa Tag-ulan at Kaligtasan sa Baha",
    description:
      "Iwasang lumusong sa tubig-baha upang makaiwas sa leptospirosis, pakuluan ang inuming tubig kung nawalan ng suplay, at panatilihing naka-save offline ang mga emergency hotline.",
    area: "Buong Bansa",
  },
};

const BASELINE_ARTICLES_BY_ID = new Map(
  FALLBACK_ARTICLES.map((a) => [a.id, a]),
);
const BASELINE_ALERTS_BY_ID = new Map(FALLBACK_ALERTS.map((a) => [a.id, a]));

/**
 * Localizes Day-0 bundled fallback articles when `lang === "fil"` and the
 * stored record still matches the bundled English baseline.
 */
export function localizeFallbackArticle(
  article: LocalArticle,
  lang: "en" | "fil",
): LocalArticle {
  if (lang !== "fil") return article;
  const baseline = BASELINE_ARTICLES_BY_ID.get(article.id);
  const fil = FIL_FALLBACK_ARTICLES[article.id];
  if (!baseline || !fil) return article;
  return {
    ...article,
    title:
      article.title.trim() === baseline.title.trim() ? fil.title : article.title,
    category:
      article.category.trim() === baseline.category.trim()
        ? fil.category
        : article.category,
    content:
      article.content.trim() === baseline.content.trim()
        ? fil.content
        : article.content,
  };
}

/**
 * Localizes Day-0 bundled fallback advisories when `lang === "fil"` and the
 * stored record still matches the bundled English baseline.
 */
export function localizeFallbackAlert(
  alert: LocalAlert,
  lang: "en" | "fil",
): LocalAlert {
  if (lang !== "fil") return alert;
  const baseline = BASELINE_ALERTS_BY_ID.get(alert.id);
  const fil = FIL_FALLBACK_ALERTS[alert.id];
  if (!baseline || !fil) return alert;
  return {
    ...alert,
    title: alert.title.trim() === baseline.title.trim() ? fil.title : alert.title,
    description:
      alert.description.trim() === baseline.description.trim()
        ? fil.description
        : alert.description,
    area:
      (alert.area ?? "").trim() === (baseline.area ?? "").trim()
        ? fil.area
        : alert.area,
  };
}
