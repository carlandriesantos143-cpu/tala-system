import type { Language } from "../constants/i18n";
import { initialData } from "./initialData";
import type { TriageFlowData, Urgency } from "./types";

/**
 * Filipino/Tagalog translations for the bundled default triage protocol.
 * Applied ONLY when `lang === "fil"` AND a field still matches the bundled
 * English default, so Super Admin custom edits in Supabase are never overwritten.
 */
const FIL_DISCLAIMER =
  "Nagbibigay ang TALA ng pangkalahatang gabay pangkalusugan at pagsusuri ng sintomas lamang. Hindi ito medikal na diagnosis at hindi kapalit ng pagsusuri ng lisensyadong doktor, nurse, o emergency medical team. Para sa malubha o biglaang panganib sa buhay, tumawag agad sa 911 o pumunta sa pinakamalapit na ospital.";

const FIL_AGE_GROUPS: Record<number, { label: string; rangeDesc: string }> = {
  1: { label: "Bagong Silang", rangeDesc: "0 – 28 araw" },
  2: { label: "Sanggol", rangeDesc: "1 – 11 buwan" },
  3: { label: "Batang Paslit", rangeDesc: "1 – 5 taon" },
  4: { label: "Bata", rangeDesc: "6 – 12 taon" },
  5: { label: "Kabataan", rangeDesc: "13 – 17 taon" },
  6: { label: "Nasa Hustong Gulang", rangeDesc: "18 – 59 taon" },
  7: { label: "Senior Citizen", rangeDesc: "60 taon pataas" },
};

const FIL_USER_TYPES: Record<number, { label: string; description: string }> = {
  1: {
    label: "Residente / Tagapag-alaga",
    description: "Nagsusuri ng sintomas para sa sarili o miyembro ng pamilya",
  },
  2: {
    label: "Community Health Worker",
    description: "Boluntaryo sa komunidad na tumutulong sa gabay pangkalusugan",
  },
  3: {
    label: "Komadrona / Nurse",
    description: "Lisensyadong manggagawang pangkalusugan sa health station",
  },
  4: {
    label: "Doktor ng Klinika",
    description: "Doktor sa primary care facility o health center",
  },
};

const FIL_RED_FLAGS: Record<number, { symptom: string; instruction: string }> =
  {
    1: {
      symptom: "Walang malay o hindi sumasagot",
      instruction:
        "Huwag basta galawin. Tumawag agad sa emergency services (911). Suriin ang daluyan ng hangin at paghinga.",
    },
    2: {
      symptom: "Matinding hirap sa paghinga o naghahabol ng hininga",
      instruction:
        "Paupuin nang maayos ang pasyente. Tiyaking walang nakabara sa paghinga. Tumawag agad ng ambulansya o 911.",
    },
    3: {
      symptom: "Kasalukuyang nangingisay / kombulsyon",
      instruction:
        "Itagilid nang marahan ang pasyente. HUWAG pigilan o maglagay ng kahit ano sa bibig. Orasan ang pangingisay at humingi agad ng tulong.",
    },
    4: {
      symptom: "Malakas na pagdurugo na hindi tumitigil",
      instruction:
        "Diinan nang direkta at tuloy-tuloy ang sugat gamit ang malinis na tela. Itaas ang nasugatang bahagi kung maaari at dalhin agad sa ospital.",
    },
    5: {
      symptom:
        "Pananakit ng dibdib na may pagpapawis at sakit sa braso o panga",
      instruction:
        "Panatilihing kalmado at nakapahinga ang pasyente. Tumawag agad sa 911 o pumunta sa pinakamalapit na ER.",
    },
    6: {
      symptom:
        "Matinding dehydration (lubog ang mata, hindi makainom, matagal bumalik ang kurot sa balat)",
      instruction:
        "Simulan agad ang ORS kung kaya pang uminom. Dalhin agad sa health facility o ospital para sa swero (IV fluids).",
    },
    7: {
      symptom:
        "Mataas na lagnat (>39°C) sa batang wala pang 5 taong gulang na may panganib",
      instruction:
        "Magbigay ng tamang dosis ng paracetamol at punasan ng maligamgam na tubig. Dalhin agad sa ospital nang walang pagkaantala.",
    },
    8: {
      symptom: "Biglaang matinding sakit ng ulo na may paninigas ng leeg at lagnat",
      instruction:
        "Posibleng meningitis. Huwag nang maghintay — dalhin agad sa pinakamalapit na ospital.",
    },
    9: {
      symptom: "Kagat ng ahas o hayop na may pamamaga o hirap sa paghinga",
      instruction:
        "Panatilihing hindi gumagalaw ang pasyente. HUWAG talian nang mahigpit o sipsipin ang kamandag. Dalhin agad sa ospital.",
    },
    10: {
      symptom: "Nakainom o nakalunok ng lason o hindi kilalang kemikal",
      instruction:
        "HUWAG pilitin na sumuka. Alamin ang nalunok kung ligtas. Tumawag agad sa Poison Control o pumunta sa ER.",
    },
  };

const FIL_CLUSTERS: Record<number, { name: string; description: string }> = {
  1: {
    name: "Lagnat at Impeksyon",
    description: "Mga tanong para sa mga sintomas na may kaugnayan sa lagnat",
  },
  2: {
    name: "Paghinga at Ubo",
    description: "Mga tanong para sa ubo, sipon, at hirap sa paghinga",
  },
  3: {
    name: "Tiyan at Pagtatae",
    description: "Mga tanong para sa pagtatae, pagsusuka, at pananakit ng tiyan",
  },
  4: {
    name: "Kalusugan ng Buntis",
    description: "Mga tanong para sa mga buntis at bagong panganak",
  },
};

const FIL_QUESTIONS: Record<
  number,
  {
    question: string;
    yesLabel: string;
    yesAction: string;
    noLabel: string;
    noAction: string;
  }
> = {
  101: {
    question: "Lagpas ba sa 39°C (102.2°F) ang temperatura?",
    yesLabel: "Mataas na Lagnat",
    yesAction:
      "Magbigay ng paracetamol at punasan ng maligamgam na tubig. Magpatingin sa health center kung tumagal nang mahigit 24 oras o may babala ng panganib.",
    noLabel: "Suriin pa ang sintomas",
    noAction: "Magpatuloy upang suriin kung may pantal o pananakit ng kasukasuan.",
  },
  102: {
    question: "May lagnat ba na may kasamang pantal o pananakit ng kasukasuan?",
    yesLabel: "Posibleng Dengue",
    yesAction:
      "Uminom ng sapat na tubig o ORS. Iwasan ang aspirin o ibuprofen. Magpatingin agad sa klinika o health center para sa CBC at dengue test.",
    noLabel: "Suriin ang tagal",
    noAction: "Suriin kung matagal na ang lagnat.",
  },
  103: {
    question: "Tumagal na ba nang mahigit 7 araw ang lagnat?",
    yesLabel: "Matagal na Lagnat",
    yesAction:
      "Magpatingin sa health center o doktor para sa laboratory test at masusing pagsusuri.",
    noLabel: "Bagong simula ng lagnat",
    noAction:
      "Ipagpatuloy ang pagsubaybay, uminom ng maraming tubig, at magpatingin agad kung lumala.",
  },
  201: {
    question: "Mabilis ba ang paghinga para sa kanyang edad?",
    yesLabel: "Posibleng Pulmonya",
    yesAction:
      "Bilangin ang paghinga at magpatingin agad sa health center o ospital para sa pagsusuri at gamutan.",
    noLabel: "Suriin ang tagal ng ubo",
    noAction: "Magpatuloy upang suriin kung gaano katagal na ang ubo.",
  },
  202: {
    question: "Tumagal na ba nang mahigit 2 linggo ang ubo?",
    yesLabel: "Posibleng TB",
    yesAction:
      "Magsuot ng face mask at magpatingin sa health center para sa libreng pagsusuri ng plema at chest X-ray.",
    noLabel: "Suriin kung may hika o wheezing",
    noAction: "Suriin kung may tunog o sikip sa dibdib kapag humihinga.",
  },
  203: {
    question: "May tunog (wheezing) o paninikip ba ng dibdib?",
    yesLabel: "Posibleng Hika",
    yesAction:
      "Gumamit ng iniresetang inhaler o nebulizer kung mayroon. Magpatingin sa klinika kung hindi bumuti o hirap huminga.",
    noLabel: "Walang wheezing",
    noAction:
      "Magpahinga, uminom ng maligamgam na tubig, at magpatingin kung hindi bumuti.",
  },
  301: {
    question: "May dugo ba sa dumi?",
    yesLabel: "Pagtataeng may Dugo",
    yesAction:
      "Magbigay ng ORS. HUWAG uminom ng gamot pampatigil ng pagtatae nang walang reseta. Magpatingin agad sa doktor o health center.",
    noLabel: "Suriin ang dehydration",
    noAction: "Suriin kung may palatandaan ng kakulangan ng tubig sa katawan.",
  },
  302: {
    question:
      "May palatandaan ba ng katamtamang dehydration (uhaw na uhaw, balisa, tuyo ang bibig)?",
    yesLabel: "Katamtamang Dehydration",
    yesAction:
      "Magbigay nang madalas ng ORS (paunti-unting higop sa loob ng 4 na oras). Magpatingin sa health center kung hindi bumuti o nagsusuka.",
    noLabel: "Walang dehydration",
    noAction:
      "Magbigay ng ORS o malinis na tubig pagkatapos ng bawat pagdumi. Ipagpatuloy ang pagkain at pagpapasuso.",
  },
  401: {
    question: "May pagdurugo ba habang nagbubuntis?",
    yesLabel: "Emerhensya sa Pagbubuntis",
    yesAction:
      "Pahigain nang nakatagilid sa kaliwa. HUWAG magpasuri nang panloob sa bahay. Dalhin agad sa pinakamalapit na ospital.",
    noLabel: "Suriin ang pre-eclampsia",
    noAction: "Suriin kung may palatandaan ng mataas na presyon sa pagbubuntis.",
  },
  402: {
    question:
      "May matinding sakit ng ulo na may panlalabo ng paningin at pamamanas?",
    yesLabel: "Posibleng Pre-eclampsia",
    yesAction:
      "I-check ang blood pressure kung may aparato. Panatilihing nakahiga at kalmado. Dalhin agad sa ospital para sa agarang pagsusuri.",
    noLabel: "Karaniwang sintomas ng pagbubuntis",
    noAction:
      "Ipagpatuloy ang regular na prenatal check-up at magpatingin kung magbago ang sintomas.",
  },
};

const FIL_RESULTS: Record<
  Urgency,
  {
    title: string;
    description: string;
    defaultAction: string;
    escalationNote: string;
    timeframe: string;
    followUp: string;
  }
> = {
  Emergency: {
    title: "Emerhensya: Agarang Pagtulong",
    description:
      "Malubhang kondisyon na nangangailangan ng agarang pagpunta sa ospital",
    defaultAction:
      "Tumawag agad sa 911 o gumamit ng pinakamabilis na sasakyan papunta sa pinakamalapit na ospital. Magbigay ng pangunang lunas habang naghihintay.",
    escalationNote:
      "Kung walang agarang sasakyan, tumawag sa lokal na emergency hotline o health station.",
    timeframe: "Agaran",
    followUp: "Tuloy-tuloy na pagbabantay hanggang makarating sa ospital",
  },
  Urgent: {
    title: "Agaran: Magpatingin Ngayong Araw",
    description:
      "Seryosong sintomas na kailangang masuri ng doktor o nurse sa loob ng ilang oras",
    defaultAction:
      "Pumunta sa pinakamalapit na health center o klinika sa loob ng 4 na oras para sa pagsusuri. Itala ang oras at mga sintomas na naramdaman.",
    escalationNote:
      "Kung lumala ang kondisyon bago makarating sa klinika, tumawag agad sa 911.",
    timeframe: "Sa loob ng 4 na oras",
    followUp: "Suriin ang kalagayan tuwing 2 oras hanggang masuri ng doktor",
  },
  "Semi-Urgent": {
    title: "Kailangan ng Pagsusuri sa Klinika",
    description:
      "Mga sintomas na kailangang ipatingin sa loob ng 1 hanggang 3 araw",
    defaultAction:
      "Magpa-check-up sa health station o klinika sa loob ng 72 oras. Sundin ang gabay sa pag-aalaga sa bahay at uminom ng sapat na tubig.",
    escalationNote:
      "Kung lumala ang sintomas o may bagong babala ng panganib, pumunta agad sa klinika o ER.",
    timeframe: "Sa loob ng 72 oras",
    followUp: "Araw-araw na pagsubaybay sa sintomas",
  },
  "Non-Urgent": {
    title: "Alaga sa Bahay at Pagsubaybay",
    description:
      "Banayad na sintomas na maaaring alagaan sa bahay habang binabantayan",
    defaultAction:
      "Magpahinga, uminom ng sapat na malinis na tubig o ORS, at obserbahan ang mga sintomas. Magpatingin sa klinika kung walang pagbuti.",
    escalationNote:
      "Kung walang pagbuti pagkalipas ng 2 hanggang 3 araw o lumala ang sintomas, magpatingin agad sa health center.",
    timeframe: "5–7 araw",
    followUp: "Bantayan at magpatingin kung magpatuloy",
  },
};

export const FIL_URGENCY_LABELS: Record<Urgency, string> = {
  Emergency: "Emerhensya",
  Urgent: "Agaran",
  "Semi-Urgent": "Kailangan ng Pagsusuri",
  "Non-Urgent": "Alaga sa Bahay",
};

export function localizeUrgencyLabel(urgency: Urgency, lang: Language): string {
  return lang === "fil" ? FIL_URGENCY_LABELS[urgency] : urgency;
}

export function localizeSeverityLabel(
  severity: "Critical" | "High",
  lang: Language,
): string {
  if (lang !== "fil") return severity;
  return severity === "Critical" ? "Kritikal" : "Mataas";
}

function sameDefault(current: string, baseline: string | undefined): boolean {
  if (!baseline) return false;
  return current.trim() === baseline.trim();
}

/**
 * Returns a localized view of `TriageFlowData` when `lang === "fil"`.
 * Only replaces text that matches the bundled English defaults so custom
 * Super Admin edits in Supabase remain intact.
 */
export function localizeTriageData(
  data: TriageFlowData,
  lang: Language,
): TriageFlowData {
  if (lang !== "fil") return data;

  const defaultAgeById = new Map(initialData.ageGroups.map((a) => [a.id, a]));
  const defaultUserById = new Map(initialData.userTypes.map((u) => [u.id, u]));
  const defaultFlagById = new Map(initialData.redFlags.map((f) => [f.id, f]));
  const defaultClusterById = new Map(
    initialData.symptomClusters.map((c) => [c.id, c]),
  );
  const defaultQuestionById = new Map(
    initialData.symptomClusters.flatMap((c) =>
      c.questions.map((q) => [q.id, q] as const),
    ),
  );
  const defaultResultByUrgency = new Map(
    initialData.resultConfigs.map((r) => [r.urgency, r]),
  );

  return {
    ...data,
    disclaimer: sameDefault(data.disclaimer, initialData.disclaimer)
      ? FIL_DISCLAIMER
      : data.disclaimer,
    ageGroups: data.ageGroups.map((ag) => {
      const def = defaultAgeById.get(ag.id);
      const fil = FIL_AGE_GROUPS[ag.id];
      if (!def || !fil) return ag;
      return {
        ...ag,
        label: sameDefault(ag.label, def.label) ? fil.label : ag.label,
        rangeDesc: sameDefault(ag.rangeDesc, def.rangeDesc)
          ? fil.rangeDesc
          : ag.rangeDesc,
      };
    }),
    userTypes: data.userTypes.map((ut) => {
      const def = defaultUserById.get(ut.id);
      const fil = FIL_USER_TYPES[ut.id];
      if (!def || !fil) return ut;
      return {
        ...ut,
        label: sameDefault(ut.label, def.label) ? fil.label : ut.label,
        description: sameDefault(ut.description, def.description)
          ? fil.description
          : ut.description,
      };
    }),
    redFlags: data.redFlags.map((rf) => {
      const def = defaultFlagById.get(rf.id);
      const fil = FIL_RED_FLAGS[rf.id];
      if (!def || !fil) return rf;
      return {
        ...rf,
        symptom: sameDefault(rf.symptom, def.symptom)
          ? fil.symptom
          : rf.symptom,
        instruction: sameDefault(rf.instruction, def.instruction)
          ? fil.instruction
          : rf.instruction,
      };
    }),
    symptomClusters: data.symptomClusters.map((cluster) => {
      const defC = defaultClusterById.get(cluster.id);
      const filC = FIL_CLUSTERS[cluster.id];
      return {
        ...cluster,
        name:
          defC && filC && sameDefault(cluster.name, defC.name)
            ? filC.name
            : cluster.name,
        description:
          defC && filC && sameDefault(cluster.description, defC.description)
            ? filC.description
            : cluster.description,
        questions: cluster.questions.map((q) => {
          const defQ = defaultQuestionById.get(q.id);
          const filQ = FIL_QUESTIONS[q.id];
          if (!defQ || !filQ) return q;
          return {
            ...q,
            question: sameDefault(q.question, defQ.question)
              ? filQ.question
              : q.question,
            yesBranch: {
              ...q.yesBranch,
              label: sameDefault(q.yesBranch.label, defQ.yesBranch.label)
                ? filQ.yesLabel
                : q.yesBranch.label,
              action: sameDefault(q.yesBranch.action, defQ.yesBranch.action)
                ? filQ.yesAction
                : q.yesBranch.action,
            },
            noBranch: {
              ...q.noBranch,
              label: sameDefault(q.noBranch.label, defQ.noBranch.label)
                ? filQ.noLabel
                : q.noBranch.label,
              action: sameDefault(q.noBranch.action, defQ.noBranch.action)
                ? filQ.noAction
                : q.noBranch.action,
            },
          };
        }),
      };
    }),
    resultConfigs: data.resultConfigs.map((rc) => {
      const defR = defaultResultByUrgency.get(rc.urgency);
      const filR = FIL_RESULTS[rc.urgency];
      if (!defR || !filR) return rc;
      return {
        ...rc,
        title: sameDefault(rc.title, defR.title) ? filR.title : rc.title,
        description: sameDefault(rc.description, defR.description)
          ? filR.description
          : rc.description,
        defaultAction: sameDefault(rc.defaultAction, defR.defaultAction)
          ? filR.defaultAction
          : rc.defaultAction,
        escalationNote: sameDefault(rc.escalationNote, defR.escalationNote)
          ? filR.escalationNote
          : rc.escalationNote,
        timeframe:
          rc.timeframe && sameDefault(rc.timeframe, defR.timeframe)
            ? filR.timeframe
            : rc.timeframe,
        followUp:
          rc.followUp && sameDefault(rc.followUp, defR.followUp)
            ? filR.followUp
            : rc.followUp,
      };
    }),
  };
}
