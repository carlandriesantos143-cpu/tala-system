export type Language = "en" | "fil";

export interface ResidentTranslations {
  common: {
    appSubtitle: string;
    online: string;
    offline: string;
    simOfflineShort: string;
    back: string;
    next: string;
    close: string;
    cancel: string;
    exit: string;
    continueLabel: string;
    refresh: string;
    syncing: string;
    loading: string;
    callNow: string;
    open247: string;
    all: string;
    copySummary: string;
    copied: string;
    printPdf: string;
  };
  trustBar: {
    syncedReady: string;
    usingBundled: string;
    offlineUsingSaved: string;
    simulatedUsingDexie: string;
    simulateOffline: string;
    queuedSuffix: string;
    backOnlineSynced: string;
    backOnlineReconnected: string;
    simEnabledToast: string;
  };
  offlineBadge: {
    offlineTitle: string;
    offlineBody: string;
    simulatedTitle: string;
    simulatedBody: string;
    queuedLabel: string;
    dismiss: string;
  };
  disclaimer: {
    lead: string;
    body: string;
    independenceNote: string;
  };
  landing: {
    title: string;
    subtitle: string;
    offlineFeatureTitle: string;
    offlineFeatureBody: string;
    privacyFeatureTitle: string;
    privacyFeatureBody: string;
    openGuideCta: string;
    staffPortalCta: string;
    footerLine: string;
    simulateOfflineHint: string;
  };
  nav: {
    home: string;
    triage: string;
    guides: string;
    emergency: string;
  };
  home: {
    greetingMorning: string;
    greetingAfternoon: string;
    greetingEvening: string;
    prompt: string;
    offlineNoticeTitle: string;
    offlineNoticeBody: string;
    advisoriesHeading: string;
    communityAdvisoryFallback: string;
    startTriageTitle: string;
    startTriageSub: string;
    guidesTitle: string;
    guidesSub: string;
    contactsTitle: string;
    contactsSub: string;
    emergencyTitle: string;
    emergencySub: string;
    dailyTipHeading: string;
    defaultDailyTip: string;
  };
  triage: {
    headerTitle: string;
    stepPrefix: string;
    stepOf: string;
    stepLabels: [string, string, string, string, string];
    exitTitle: string;
    exitBody: string;
    disclaimerHeading: string;
    disclaimerBullets: [string, string, string];
    disclaimerAgree: string;
    patientInfoHeading: string;
    patientInfoSub: string;
    ageGroupLabel: string;
    whoUsingLabel: string;
    noAgeGroups: string;
    noUserTypes: string;
    redFlagsHeading: string;
    redFlagsSub: string;
    emergencyDetectedTitle: string;
    emergencyDetectedSub: string;
    noRedFlagsConfigured: string;
    ifNoneApply: string;
    symptomsHeading: string;
    symptomsSub: string;
    noAgeQuestionsTitle: string;
    noAgeQuestionsBody: string;
    selectCategoryPrompt: string;
    selectCategorySub: string;
    categoryOutcomePrefix: string;
    categoryOutcomeHint: string;
    incompleteReminder: string;
    yes: string;
    no: string;
    viewEmergencyResult: string;
    getResult: string;
    careCard: {
      redHeader: string;
      redSub: string;
      amberHeader: string;
      amberSub: string;
      greenHeader: string;
      greenSub: string;
      whatToDo: string;
      doHeading: string;
      dontHeading: string;
      escalationHeading: string;
      redFlagsDetected: string;
      call911Cta: string;
      openHotlinesCta: string;
      viewStationsCta: string;
      homeCareDos: [string, string, string];
      homeCareDonts: [string, string, string];
    };
    summary: {
      title: string;
      subtitle: string;
      raNotice: string;
      timestampLabel: string;
      tierLabel: string;
      ageLabel: string;
      userTypeLabel: string;
      clustersLabel: string;
      redFlagsLabel: string;
      actionLabel: string;
      none: string;
      outboxQueuedNote: string;
      outboxSyncedNote: string;
      copiedToast: string;
      copyFailedToast: string;
    };
    startNew: string;
    goHome: string;
  };
  guides: {
    headerTitle: string;
    searchPlaceholder: string;
    minReadSuffix: string;
    noGuidesTitle: string;
    tryDifferentSearch: string;
    noGuidesSynced: string;
    backToGuides: string;
  };
  contacts: {
    headerTitle: string;
    searchPlaceholder: string;
    noContactsTitle: string;
    tryDifferentSearch: string;
    noContactsSynced: string;
    communityDirectory: string;
    nationwideHeading: string;
    localContacts: {
      sectionTitle: string;
      privacyNote: string;
      addButton: string;
      closeForm: string;
      emptyState: string;
      nameLabel: string;
      namePlaceholder: string;
      phoneLabel: string;
      phonePlaceholder: string;
      categoryLabel: string;
      saveButton: string;
      deleteAriaPrefix: string;
      savedToast: string;
      deletedToast: string;
      labelNames: {
        "Health Center": string;
        Hospital: string;
        "Family / ICE": string;
      };
    };
  };
  emergency: {
    title: string;
    subtitle: string;
    call911Title: string;
    nationalHotlineSub: string;
    nationalHotlinesHeading: string;
    personalContactsHeading: string;
    manageLocalContacts: string;
    noPersonalContactsHint: string;
    localDirectoryHeading: string;
    viewAllContacts: string;
    whileWaitingHeading: string;
    immediateSteps: { step: string; detail: string }[];
    footerNote: string;
  };
}

export const TRANSLATIONS: Record<Language, ResidentTranslations> = {
  en: {
    common: {
      appSubtitle: "Offline Health Guide",
      online: "Online",
      offline: "Offline",
      simOfflineShort: "Sim Offline",
      back: "Back",
      next: "Next",
      close: "Close",
      cancel: "Cancel",
      exit: "Exit",
      continueLabel: "Continue",
      refresh: "Refresh",
      syncing: "Syncing...",
      loading: "Loading...",
      callNow: "Call",
      open247: "24/7",
      all: "All",
      copySummary: "Copy Summary",
      copied: "Copied",
      printPdf: "Print / Save PDF",
    },
    trustBar: {
      syncedReady: "Synced · Ready offline",
      usingBundled: "Bundled guide · Ready offline",
      offlineUsingSaved: "Offline mode · Using saved guides",
      simulatedUsingDexie: "Simulated offline · Serving from IndexedDB",
      simulateOffline: "Simulate Offline",
      queuedSuffix: "queued",
      backOnlineSynced: "Back online · Queued triage log synced",
      backOnlineReconnected: "Back online · Live connection restored",
      simEnabledToast: "Simulated Offline ON · Serving saved data from IndexedDB",
    },
    offlineBadge: {
      offlineTitle: "Offline Mode",
      offlineBody:
        "No internet connection. Saved guides, hotlines, and triage remain available.",
      simulatedTitle: "Simulated Offline · Serving from IndexedDB",
      simulatedBody:
        "Simulated offline mode is active. Completed triage logs queue locally until you reconnect.",
      queuedLabel: "queued for sync",
      dismiss: "Dismiss offline notice",
    },
    disclaimer: {
      lead: "Health guidance only:",
      body: "TALA is not a medical diagnosis or a substitute for professional medical care. For emergencies, call 911 or go to the nearest hospital immediately.",
      independenceNote:
        "Independent public health guide · Not affiliated with DOH or any LGU.",
    },
    landing: {
      title: "Offline-First Philippine Health Guide",
      subtitle:
        "Calm symptom triage, disaster health guides, and verified nationwide emergency hotlines built to stay usable during power outages and weak signal.",
      offlineFeatureTitle: "Works offline from first open:",
      offlineFeatureBody:
        "Core emergency numbers, triage steps, and first-aid guides are stored locally on your device.",
      privacyFeatureTitle: "No resident login or personal records:",
      privacyFeatureBody:
        "Access health guidance immediately without entering your name, address, or phone number.",
      openGuideCta: "Open Offline Health Guide",
      staffPortalCta: "Staff Portal",
      footerLine:
        "Independent public health guide · Not affiliated with DOH or any LGU.",
      simulateOfflineHint: "Test offline IndexedDB reads and outbox queueing",
    },
    nav: {
      home: "Home",
      triage: "Triage",
      guides: "Guides",
      emergency: "Emergency",
    },
    home: {
      greetingMorning: "Good morning",
      greetingAfternoon: "Good afternoon",
      greetingEvening: "Good evening",
      prompt: "How can TALA help you today?",
      offlineNoticeTitle: "Offline mode active",
      offlineNoticeBody:
        "Saved health guides, triage, and emergency hotlines remain available without internet.",
      advisoriesHeading: "Active Health Advisories",
      communityAdvisoryFallback: "Community Advisory",
      startTriageTitle: "Start Health Triage",
      startTriageSub: "Step-by-step symptom guidance in 2 minutes",
      guidesTitle: "Health Guides",
      guidesSub: "Offline first aid & flood tips",
      contactsTitle: "Hotlines & Contacts",
      contactsSub: "Nationwide hotlines & your local contacts",
      emergencyTitle: "Emergency SOS",
      emergencySub: "Immediate 911 & Red Cross hotlines",
      dailyTipHeading: "Daily Health Tip",
      defaultDailyTip:
        "Wash hands with soap and clean water for at least 20 seconds before eating and after flood exposure.",
    },
    triage: {
      headerTitle: "Health Triage",
      stepPrefix: "Step",
      stepOf: "of 5",
      stepLabels: [
        "Disclaimer",
        "Patient Info",
        "Red Flags",
        "Symptoms",
        "Care Card",
      ],
      exitTitle: "Exit triage?",
      exitBody: "Your current answers will be cleared and are never linked to your identity.",
      disclaimerHeading: "Before You Start",
      disclaimerBullets: [
        "This tool offers general guidance, not a medical diagnosis.",
        "Always consult a licensed clinician for persistent or worsening symptoms.",
        "Call 911 immediately for any life-threatening emergency.",
      ],
      disclaimerAgree:
        "I understand this is a guidance tool, not a medical diagnosis",
      patientInfoHeading: "Patient Context",
      patientInfoSub: "Select age group and who is using this guide",
      ageGroupLabel: "Age Group",
      whoUsingLabel: "Who is using this tool?",
      noAgeGroups: "No age groups configured.",
      noUserTypes: "No user roles configured.",
      redFlagsHeading: "Emergency Warning Signs",
      redFlagsSub: "Tap if ANY severe warning sign is present right now",
      emergencyDetectedTitle: "Emergency Sign Selected",
      emergencyDetectedSub: "selected. Tap below for immediate emergency steps.",
      noRedFlagsConfigured: "No red flags configured.",
      ifNoneApply: "If none of these apply, tap Next to continue screening.",
      symptomsHeading: "Symptom Check",
      symptomsSub: "Choose a symptom category and answer Yes or No",
      noAgeQuestionsTitle: "No age-specific questions configured",
      noAgeQuestionsBody:
        "Please consult a health station worker. Tap Get Result for safe next steps.",
      selectCategoryPrompt: "Select a symptom category above",
      selectCategorySub: "Answer the screening questions to get a care card",
      categoryOutcomePrefix: "Category guidance:",
      categoryOutcomeHint:
        "Tap Get Result below, or select another category if other symptoms apply.",
      incompleteReminder:
        "Finish answering every started symptom category to unlock your care card.",
      yes: "Yes",
      no: "No",
      viewEmergencyResult: "View Emergency Care Steps",
      getResult: "Get Care Card",
      careCard: {
        redHeader: "Emergency: Seek Immediate Help",
        redSub: "Call emergency services or go to the nearest ER now",
        amberHeader: "Visit Community Health Station",
        amberSub: "Clinical review recommended based on reported symptoms",
        greenHeader: "Home Care & Monitor",
        greenSub: "Supportive home care with close symptom monitoring",
        whatToDo: "Recommended Next Steps",
        doHeading: "Do",
        dontHeading: "Avoid",
        escalationHeading: "Seek urgent care if symptoms worsen",
        redFlagsDetected: "Warning Signs Reported",
        call911Cta: "Call Emergency Services (911)",
        openHotlinesCta: "View All Emergency Hotlines",
        viewStationsCta: "View Health Station Contacts",
        homeCareDos: [
          "Rest and drink clean water or Oral Rehydration Solution (ORS) regularly.",
          "Monitor temperature and breathing every 4 to 6 hours.",
          "Keep this summary ready if you decide to consult a clinic.",
        ],
        homeCareDonts: [
          "Do not take antibiotics or aspirin unless prescribed by a doctor.",
          "Do not ignore new danger signs such as severe pain, rash, or fast breathing.",
          "Do not delay clinic care if symptoms do not improve within 48 hours.",
        ],
      },
      summary: {
        title: "Zero-PII Triage Summary",
        subtitle: "Show or share with a clinician during handoff",
        raNotice: "RA 10173 Privacy: Zero name, address, or phone stored",
        timestampLabel: "Timestamp",
        tierLabel: "Urgency Tier",
        ageLabel: "Age Bracket",
        userTypeLabel: "Assessed By",
        clustersLabel: "Symptom Categories",
        redFlagsLabel: "Red Flags Checked",
        actionLabel: "Guidance",
        none: "None",
        outboxQueuedNote: "Saved locally (offline outbox) · Syncs automatically when online",
        outboxSyncedNote: "Logged anonymously (zero personal identifiers)",
        copiedToast: "Zero-PII summary copied to clipboard.",
        copyFailedToast: "Could not copy summary on this device.",
      },
      startNew: "Start New Assessment",
      goHome: "Back to Home",
    },
    guides: {
      headerTitle: "Health Guides",
      searchPlaceholder: "Search fever, lagnat, dengue, flood, wound...",
      minReadSuffix: "min read",
      noGuidesTitle: "No matching guides found",
      tryDifferentSearch: "Try a different keyword or select All categories.",
      noGuidesSynced: "No guides saved yet. Connect online to refresh.",
      backToGuides: "Back to Guides",
    },
    contacts: {
      headerTitle: "Hotlines & Contacts",
      searchPlaceholder: "Search hotline, clinic, hospital...",
      noContactsTitle: "No contacts found",
      tryDifferentSearch: "Try another search keyword or category.",
      noContactsSynced: "No contacts saved yet.",
      communityDirectory: "Nationwide Directory",
      nationwideHeading: "Nationwide Emergency & Health Hotlines",
      localContacts: {
        sectionTitle: "My Local Contacts",
        privacyNote: "Saved only on this device · Never uploaded to any server.",
        addButton: "Add Contact",
        closeForm: "Cancel",
        emptyState:
          "Add your nearest barangay health center, hospital, or family emergency contact for 1-tap offline dialing.",
        nameLabel: "Name or Facility",
        namePlaceholder: "e.g. Nearest Health Center or Family ICE",
        phoneLabel: "Phone Number",
        phonePlaceholder: "e.g. 0917 123 4567 or (02) 8123-4567",
        categoryLabel: "Category",
        saveButton: "Save to This Device",
        deleteAriaPrefix: "Delete",
        savedToast: "Saved locally on this device.",
        deletedToast: "Removed from local contacts.",
        labelNames: {
          "Health Center": "Health Center",
          Hospital: "Hospital",
          "Family / ICE": "Family / ICE",
        },
      },
    },
    emergency: {
      title: "EMERGENCY",
      subtitle: "Call for immediate help if life is in danger",
      call911Title: "Call 911 Now",
      nationalHotlineSub: "National Emergency Hotline (Police, Fire, Medical)",
      nationalHotlinesHeading: "Nationwide Emergency Hotlines",
      personalContactsHeading: "My Local Contacts",
      manageLocalContacts: "Add or manage",
      noPersonalContactsHint:
        "Save your nearest health center, hospital, or family ICE contact for 1-tap offline dialing.",
      localDirectoryHeading: "Saved Health Facilities",
      viewAllContacts: "Open full hotlines & local contacts",
      whileWaitingHeading: "While Waiting for Help",
      immediateSteps: [
        { step: "Stay calm", detail: "Take a slow breath so you can speak clearly to the dispatcher." },
        { step: "Check scene safety", detail: "Move away from floodwater, downed wires, or immediate hazards." },
        { step: "Call for help early", detail: "Tap a hotline above or ask a nearby person to dial 911." },
        { step: "Avoid moving injured patients", detail: "Keep the person still unless there is immediate danger." },
        { step: "Watch breathing", detail: "Check airway and breathing continuously until responders arrive." },
      ],
      footerNote:
        "If the person is unconscious, gasping, bleeding heavily, or having a seizure, call 911 immediately and follow dispatcher instructions.",
    },
  },
  fil: {
    common: {
      appSubtitle: "Gabay sa Kalusugan",
      online: "Online",
      offline: "Offline",
      simOfflineShort: "Sim Offline",
      back: "Bumalik",
      next: "Susunod",
      close: "Isara",
      cancel: "Kanselahin",
      exit: "Lumabas",
      continueLabel: "Ituloy",
      refresh: "I-refresh",
      syncing: "Nagsi-sync...",
      loading: "Naglo-load...",
      callNow: "Tawagan",
      open247: "24/7",
      all: "Lahat",
      copySummary: "Kopyahin ang Buod",
      copied: "Nakopya",
      printPdf: "I-print / I-save PDF",
    },
    trustBar: {
      syncedReady: "Naka-sync · Handa offline",
      usingBundled: "Naka-save na gabay · Handa offline",
      offlineUsingSaved: "Offline mode · Gamit ang naka-save na gabay",
      simulatedUsingDexie: "Simulated offline · Mula sa IndexedDB",
      simulateOffline: "Simulate Offline",
      queuedSuffix: "nakapila",
      backOnlineSynced: "Online muli · Na-sync ang nakapilang triage log",
      backOnlineReconnected: "Online muli · Naibalik ang koneksyon",
      simEnabledToast: "Naka-ON ang Simulated Offline · Gamit ang data sa IndexedDB",
    },
    offlineBadge: {
      offlineTitle: "Offline Mode",
      offlineBody:
        "Walang internet. Magagamit pa rin ang mga naka-save na gabay, hotline, at triage.",
      simulatedTitle: "Simulated Offline · Mula sa IndexedDB",
      simulatedBody:
        "Aktibo ang simulated offline mode. Nakapila nang lokal ang triage logs hanggang bumalik sa online.",
      queuedLabel: "nakapila para i-sync",
      dismiss: "Isara ang paalala",
    },
    disclaimer: {
      lead: "Gabay pangkalusugan lamang:",
      body: "Hindi ito medikal na diagnosis at hindi kapalit ng lisensyadong doktor o nurse. Para sa emerhensya, tumawag agad sa 911 o pumunta sa pinakamalapit na ospital.",
      independenceNote:
        "Malayang gabay pangkalusugan · Hindi konektado sa DOH o anumang LGU.",
    },
    landing: {
      title: "Offline-First na Gabay sa Kalusugan",
      subtitle:
        "Malinaw na triage ng sintomas, gabay sa sakuna, at mga pambansang emergency hotline na gumagana kahit walang kuryente o mahina ang signal.",
      offlineFeatureTitle: "Gumagana offline mula unang bukas:",
      offlineFeatureBody:
        "Naka-save sa iyong telepono ang mga emergency hotline, hakbang sa triage, at gabay sa pangunang lunas.",
      privacyFeatureTitle: "Walang login o personal na rekord:",
      privacyFeatureBody:
        "Gamitin agad ang gabay nang hindi nagbibigay ng pangalan, tirahan, o numero ng telepono.",
      openGuideCta: "Buksan ang Gabay sa Kalusugan",
      staffPortalCta: "Staff Portal",
      footerLine:
        "Malayang gabay pangkalusugan · Hindi konektado sa DOH o anumang LGU.",
      simulateOfflineHint: "Subukan ang offline IndexedDB at outbox queue",
    },
    nav: {
      home: "Home",
      triage: "Triage",
      guides: "Gabay",
      emergency: "Emerhensya",
    },
    home: {
      greetingMorning: "Magandang umaga",
      greetingAfternoon: "Magandang hapon",
      greetingEvening: "Magandang gabi",
      prompt: "Paano makakatulong ang TALA ngayon?",
      offlineNoticeTitle: "Aktibo ang offline mode",
      offlineNoticeBody:
        "Magagamit pa rin ang mga naka-save na gabay, triage, at emergency hotline nang walang internet.",
      advisoriesHeading: "Mga Aktibong Abiso",
      communityAdvisoryFallback: "Abisong Pangkomunidad",
      startTriageTitle: "Simulan ang Health Triage",
      startTriageSub: "Hakbang-hakbang na gabay sa sintomas sa loob ng 2 minuto",
      guidesTitle: "Mga Gabay",
      guidesSub: "Pangunang lunas at gabay sa baha",
      contactsTitle: "Mga Hotline at Kontak",
      contactsSub: "Pambansang hotline at lokal na kontak",
      emergencyTitle: "Emergency SOS",
      emergencySub: "Mabilisang tawag sa 911 at Red Cross",
      dailyTipHeading: "Paalala Ngayong Araw",
      defaultDailyTip:
        "Maghugas ng kamay gamit ang sabon at malinis na tubig nang 20 segundo bago kumain at matapos lumusong sa baha.",
    },
    triage: {
      headerTitle: "Health Triage",
      stepPrefix: "Hakbang",
      stepOf: "sa 5",
      stepLabels: [
        "Paalala",
        "Impormasyon",
        "Panganib",
        "Sintomas",
        "Gabay",
      ],
      exitTitle: "Lumabas sa triage?",
      exitBody: "Mabubura ang iyong kasalukuyang sagot at hindi ito iuugnay sa iyong pangalan.",
      disclaimerHeading: "Bago Magsimula",
      disclaimerBullets: [
        "Pangkalahatang gabay lamang ito at hindi medikal na diagnosis.",
        "Kumonsulta sa lisensyadong doktor o nurse kung lumalala ang sintomas.",
        "Tumawag agad sa 911 para sa anumang malubhang emerhensya.",
      ],
      disclaimerAgree:
        "Nauunawaan kong gabay lamang ito at hindi medikal na diagnosis",
      patientInfoHeading: "Konteksto ng Pasyente",
      patientInfoSub: "Piliin ang grupo ng edad at kung sino ang gumagamit ng gabay",
      ageGroupLabel: "Grupo ng Edad",
      whoUsingLabel: "Sino ang gumagamit nito?",
      noAgeGroups: "Walang naka-configure na grupo ng edad.",
      noUserTypes: "Walang naka-configure na uri ng gumagamit.",
      redFlagsHeading: "Mga Palatandaan ng Panganib",
      redFlagsSub: "Pindutin kung MAYROON sa mga malubhang sintomas na ito ngayon",
      emergencyDetectedTitle: "May Natukoy na Palatandaan ng Panganib",
      emergencyDetectedSub: "napili. Pindutin sa ibaba para sa agarang hakbang.",
      noRedFlagsConfigured: "Walang naka-configure na red flags.",
      ifNoneApply: "Kung wala sa mga ito, pindutin ang Susunod upang magpatuloy.",
      symptomsHeading: "Pagsusuri ng Sintomas",
      symptomsSub: "Pumili ng kategorya at sagutin ng Oo o Hindi",
      noAgeQuestionsTitle: "Walang nakatakdang tanong para sa edad na ito",
      noAgeQuestionsBody:
        "Kumonsulta sa health station worker. Pindutin ang Kunin ang Gabay para sa ligtas na hakbang.",
      selectCategoryPrompt: "Pumili ng kategorya ng sintomas sa itaas",
      selectCategorySub: "Sagutin ang mga tanong upang makita ang gabay",
      categoryOutcomePrefix: "Antas ng kategoryang ito:",
      categoryOutcomeHint:
        "Pindutin ang Kunin ang Gabay sa ibaba, o pumili ng ibang kategorya kung may iba pang sintomas.",
      incompleteReminder:
        "Tapusin ang lahat ng sinimulang kategorya upang makita ang iyong Care Card.",
      yes: "Oo",
      no: "Hindi",
      viewEmergencyResult: "Tingnan ang Hakbang sa Emerhensya",
      getResult: "Kunin ang Care Card",
      careCard: {
        redHeader: "Emerhensya: Humingi Agad ng Tulong",
        redSub: "Tumawag sa 911 o pumunta agad sa pinakamalapit na ER",
        amberHeader: "Magpatingin sa Health Station",
        amberSub: "Inirerekomenda ang pagsusuri ng doktor o nurse",
        greenHeader: "Alaga sa Bahay at Pagsubaybay",
        greenSub: "Maingat na pag-aalaga sa bahay habang minomonitor ang sintomas",
        whatToDo: "Mga Inirerekomendang Hakbang",
        doHeading: "Mga Dapat Gawin",
        dontHeading: "Mga Dapat Iwasan",
        escalationHeading: "Agarang kumonsulta kung lumala ang kalagayan",
        redFlagsDetected: "Mga Natukoy na Palatandaan ng Panganib",
        call911Cta: "Tumawag sa Emergency Services (911)",
        openHotlinesCta: "Tingnan Lahat ng Emergency Hotline",
        viewStationsCta: "Tingnan ang Mga Health Station",
        homeCareDos: [
          "Magpahinga at uminom nang madalas ng malinis na tubig o Oral Rehydration Solution (ORS).",
          "Subaybayan ang lagnat at paghinga tuwing 4 hanggang 6 na oras.",
          "Itabi ang buod na ito sakaling magpatingin sa klinika o health station.",
        ],
        homeCareDonts: [
          "Huwag uminom ng antibiotic o aspirin kung walang reseta ng doktor.",
          "Huwag balewalain ang bagong babala tulad ng matinding sakit, pantal, o mabilis na paghinga.",
          "Huwag ipagpaliban ang pagpapatingin kung walang pagbuti matapos ang 48 oras.",
        ],
      },
      summary: {
        title: "Zero-PII na Buod ng Triage",
        subtitle: "Ipakita sa health worker o doktor pagdating sa klinika",
        raNotice: "RA 10173 Privacy: Walang pangalan, tirahan, o teleponong naka-save",
        timestampLabel: "Oras at Petsa",
        tierLabel: "Antas ng Pangangailangan",
        ageLabel: "Grupo ng Edad",
        userTypeLabel: "Gumamit ng Gabay",
        clustersLabel: "Mga Kategorya ng Sintomas",
        redFlagsLabel: "Mga Red Flag na Napili",
        actionLabel: "Gabay",
        none: "Wala",
        outboxQueuedNote: "Naka-save lokal (offline outbox) · Awtomatikong magsi-sync pag online",
        outboxSyncedNote: "Naitala nang anonymous (walang personal na pagkakakilanlan)",
        copiedToast: "Nakopya ang Zero-PII na buod.",
        copyFailedToast: "Hindi makopya ang buod sa device na ito.",
      },
      startNew: "Magsimula ng Bagong Triage",
      goHome: "Bumalik sa Home",
    },
    guides: {
      headerTitle: "Mga Gabay Pangkalusugan",
      searchPlaceholder: "Maghanap: lagnat, baha, dengue, sugat, fever...",
      minReadSuffix: "min basahin",
      noGuidesTitle: "Walang tugmang gabay",
      tryDifferentSearch: "Subukan ang ibang salita o piliin ang Lahat.",
      noGuidesSynced: "Wala pang naka-save na gabay. Mag-online upang mag-refresh.",
      backToGuides: "Bumalik sa Mga Gabay",
    },
    contacts: {
      headerTitle: "Mga Hotline at Kontak",
      searchPlaceholder: "Maghanap ng hotline, klinika, o ospital...",
      noContactsTitle: "Walang nahanap na kontak",
      tryDifferentSearch: "Subukan ang ibang salita o kategorya.",
      noContactsSynced: "Wala pang naka-save na kontak.",
      communityDirectory: "Pambansang Direktoryo",
      nationwideHeading: "Mga Pambansang Emergency at Health Hotline",
      localContacts: {
        sectionTitle: "Aking Lokal na Kontak",
        privacyNote:
          "Naka-save lamang sa device na ito · Hindi ina-upload sa anumang server.",
        addButton: "Magdagdag",
        closeForm: "Kanselahin",
        emptyState:
          "I-save ang pinakamalapit na barangay health center, ospital, o pamilyang kontak para sa mabilisang tawag kahit offline.",
        nameLabel: "Pangalan o Pasilidad",
        namePlaceholder: "hal. Pinakamalapit na Health Center o Pamilya",
        phoneLabel: "Numero ng Telepono",
        phonePlaceholder: "hal. 0917 123 4567 o (02) 8123-4567",
        categoryLabel: "Kategorya",
        saveButton: "I-save sa Device na Ito",
        deleteAriaPrefix: "Burahin",
        savedToast: "Na-save lamang sa device na ito.",
        deletedToast: "Tinanggal sa mga lokal na kontak.",
        labelNames: {
          "Health Center": "Health Center",
          Hospital: "Ospital",
          "Family / ICE": "Pamilya / ICE",
        },
      },
    },
    emergency: {
      title: "EMERHENSYA",
      subtitle: "Tumawag agad kung nasa panganib ang buhay",
      call911Title: "Tumawag sa 911 Ngayon",
      nationalHotlineSub: "Pambansang Emergency Hotline (Pulis, Bumbero, Medikal)",
      nationalHotlinesHeading: "Mga Pambansang Emergency Hotline",
      personalContactsHeading: "Aking Lokal na Kontak",
      manageLocalContacts: "Magdagdag o pamahalaan",
      noPersonalContactsHint:
        "I-save ang pinakamalapit na health center, ospital, o pamilyang kontak para sa mabilisang tawag offline.",
      localDirectoryHeading: "Mga Naka-save na Pasilidad",
      viewAllContacts: "Buksan lahat ng hotline at lokal na kontak",
      whileWaitingHeading: "Habang Naghihintay ng Tulong",
      immediateSteps: [
        { step: "Manatiling kalmado", detail: "Huminga nang malalim upang malinaw na makapagbigay ng detalye." },
        { step: "Tiyakin ang kaligtasan", detail: "Lumayo sa baha, nakalaylay na kawad, o agarang panganib." },
        { step: "Tumawag agad ng tulong", detail: "Pindutin ang hotline sa itaas o humingi ng tulong sa katabi." },
        { step: "Huwag basta galawin ang pasyente", detail: "Panatilihing nakahiga maliban kung may agarang panganib." },
        { step: "Bantayan ang paghinga", detail: "Suriin ang paghinga hanggang dumating ang mga responder." },
      ],
      footerNote:
        "Kung walang malay, hirap huminga, malakas ang pagdurugo, o nangingisay, tumawag agad sa 911 at sundin ang tagubilin ng dispatcher.",
    },
  },
};

/**
 * Bilingual keyword synonyms so searching in Tagalog or English matches
 * offline guides regardless of the article's primary language.
 */
export const BILINGUAL_SEARCH_SYNONYMS: Record<string, string[]> = {
  lagnat: ["fever", "dengue", "temperature", "paracetamol"],
  fever: ["lagnat", "dengue", "paracetamol"],
  baha: ["flood", "floodwater", "leptospirosis", "typhoon", "rain"],
  bagyo: ["typhoon", "flood", "leptospirosis"],
  flood: ["baha", "leptospirosis", "typhoon"],
  leptospirosis: ["baha", "flood", "floodwater"],
  dengue: ["lagnat", "fever", "mosquito", "5s"],
  sugat: ["wound", "bleeding", "cut", "first aid"],
  dugo: ["bleeding", "wound", "blood"],
  wound: ["sugat", "bleeding", "first aid"],
  pagtatae: ["diarrhea", "ors", "dehydration", "rehydration"],
  diarrhea: ["pagtatae", "ors", "dehydration"],
  ubo: ["cough", "tb", "tuberculosis", "respiratory"],
  buntis: ["pregnancy", "pregnant", "maternal"],
  bakuna: ["immunization", "vaccine", "epi"],
  altapresyon: ["hypertension", "blood pressure"],
};
