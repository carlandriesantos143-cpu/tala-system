import Dexie, { type Table } from "dexie";
import type { PersonalContactLabel } from "../utils/personalContacts";

export interface LocalArticle {
  id: string;
  title: string;
  content: string;
  category: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface LocalAlert {
  id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  area: string;
  source: string;
  date?: string;
  created_at?: string;
}

export interface LocalContact {
  id: string;
  name: string;
  role: string;
  facility: string;
  phone: string;
  location: string;
  status: string;
  type: string;
}

export interface LocalTriageConfig {
  id: string;
  data: object;
  updated_at: string;
}

// Offline-durable anonymous triage session outbox (zero PII).
export interface PendingTriageSession {
  id?: number;
  urgency_result: string | null;
  age_group: string | null;
  user_type: string | null;
  red_flag_count: number;
  flagged_clusters: string[];
  completed: boolean;
  is_offline: boolean;
  created_at: string;
}

// Device-only personal emergency/clinic contacts (RA 10173: NEVER synced to any server).
export interface PersonalContact {
  id?: number;
  name: string;
  phone: string;
  label: PersonalContactLabel;
  createdAt: string;
}

class TALADatabase extends Dexie {
  articles!: Table<LocalArticle>;
  alerts!: Table<LocalAlert>;
  contacts!: Table<LocalContact>;
  triageConfig!: Table<LocalTriageConfig>;
  pendingSessions!: Table<PendingTriageSession>;
  personalContacts!: Table<PersonalContact>;

  constructor() {
    super("tala_db");
    this.version(1).stores({
      articles: "id, status, category",
      alerts: "id, status, priority",
      contacts: "id, status, type",
      triageConfig: "id",
    });
    // v2: offline triage session outbox
    this.version(2).stores({
      articles: "id, status, category",
      alerts: "id, status, priority",
      contacts: "id, status, type",
      triageConfig: "id",
      pendingSessions: "++id, created_at",
    });
    // v3: device-only personal local contacts (zero server sync)
    this.version(3).stores({
      articles: "id, status, category",
      alerts: "id, status, priority",
      contacts: "id, status, type",
      triageConfig: "id",
      pendingSessions: "++id, created_at",
      personalContacts: "++id, name, phone, label, createdAt",
    });
  }
}

export const db = new TALADatabase();
