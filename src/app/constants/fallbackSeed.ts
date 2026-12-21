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
