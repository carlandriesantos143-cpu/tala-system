-- ============================================================
-- TALA 2.0 — Barangay-Neutral Philippine Health Guide Seed Data
-- ------------------------------------------------------------
-- Replaces existing rows in: health_articles, emergency_contacts,
-- health_alerts, triage_config. Safe to run in Supabase SQL Editor
-- with verifiable public health references and nationwide PH hotlines.
--
-- SAFETY: TALA provides general public health guidance only and is
-- not a substitute for professional medical diagnosis or emergency care.
--
-- Sources: WHO; Department of Health (PH) public advisories (Dengue 5S,
-- IMCI, NTP/DOTS, EPI, Pinggang Pinoy); Philippine Red Cross; NDRRMC;
-- NCMH; Philippine Coast Guard; UP-PGH Poison Control.
-- ============================================================

BEGIN;

-- 1) Clear existing seeded content -------------------------------
DELETE FROM health_articles;
DELETE FROM emergency_contacts;
DELETE FROM health_alerts;
DELETE FROM triage_config;

-- 2) Health articles ---------------------------------------------
WITH creator AS (SELECT id FROM auth.users ORDER BY created_at LIMIT 1)
INSERT INTO health_articles (title, content, category, status, created_by)
SELECT v.title, v.content, v.category, 'Published', creator.id
FROM creator, (VALUES
  ('Typhoon & Flood Safety: Avoiding Leptospirosis', 'Floodwater can carry leptospira bacteria and cause skin or waterborne infections.

1. Avoid wading in floodwater whenever possible, especially with open cuts or wounds.
2. If crossing floodwater is unavoidable, wear waterproof boots and wash feet and legs immediately with clean water and soap afterward.
3. Drink only safe, boiled, or sealed water. Boil drinking water for at least 2 minutes after reaching a rolling boil.
4. Seek medical consultation promptly if you develop fever, calf muscle pain, red eyes, or yellowing of the skin/eyes within days of flood exposure.

Reference: Department of Health (PH) & NDRRMC public flood health advisories.', 'Prevention'),
  ('Dengue Prevention: The DOH 5S Strategy', 'Dengue is spread by the bite of an infected Aedes mosquito, which breeds in clean, stagnant water and bites mostly in the early morning and late afternoon.

1. Search and Destroy mosquito breeding sites weekly (containers, tires, trays, vases).
2. Self-protection measures: wear long sleeves and pants, use mosquito repellent, and use screens or nets.
3. Seek early consultation at a clinic or health center at the first sign of fever; do not self-medicate with aspirin or ibuprofen.
4. Support community fogging or spraying only when advised by local health authorities.
5. Sustain hydration with water or oral rehydration fluids.

WARNING SIGNS requiring immediate emergency care: severe abdominal pain, persistent vomiting, bleeding gums or nose, blood in vomit or stool, difficulty breathing, restlessness, or cold clammy skin.

Reference: Department of Health (PH) Dengue 5S public guidance.', 'Prevention'),
  ('Proper Handwashing to Prevent Disease', 'Handwashing with soap is one of the most effective ways to prevent diarrhea, pneumonia, and other infections. Wash hands for at least 20 seconds:

1. Wet hands with clean running water.
2. Apply soap and lather the backs of hands, between fingers, and under nails.
3. Scrub for at least 20 seconds.
4. Rinse thoroughly under running water.
5. Dry with a clean cloth or air dry.

Wash hands before eating or preparing food, before feeding a child, after using the toilet, and after coughing or sneezing.

Reference: World Health Organization (WHO) Hand Hygiene.', 'Prevention'),
  ('Oral Rehydration Solution (ORS) for Diarrhea', 'Most complications from diarrhea are caused by dehydration. Oral Rehydration Solution (ORS) replaces lost water and salts safely.

How to prepare: Dissolve 1 standard ORS packet in 1 liter of clean drinking water. Use within 24 hours. In an emergency without packets, mix 1 liter clean water + 6 level teaspoons sugar + 1/2 level teaspoon salt.

How to give: Offer small sips every 1 to 2 minutes using a cup and spoon after each loose stool. Continue breastfeeding infants.

Refer urgently if the person cannot drink, is very sleepy or unconscious, has sunken eyes, has blood in the stool, or shows no improvement.

Reference: WHO / DOH Management of Diarrhoea and ORS.', 'First Aid'),
  ('Fever in Children: What to Watch For', 'Most childhood fevers are caused by common infections, but certain warning signs require urgent medical evaluation.

Home care: Offer plenty of fluids, dress the child lightly, and do tepid sponging with lukewarm water (never cold water or alcohol). Use weight-appropriate fever medication only as advised by a clinician.

Seek immediate medical care for ANY DANGER SIGN: unable to drink or breastfeed, vomits everything, convulsions, very sleepy or hard to wake, fast or difficult breathing, stiff neck, non-fading rash, or fever in an infant under 3 months.

Do not give aspirin to children.

Reference: WHO Integrated Management of Childhood Illness (IMCI).', 'First Aid'),
  ('Controlling Bleeding and Basic Wound Care', 'Quick first aid can slow bleeding and reduce infection risk.

For serious bleeding: Apply firm, direct pressure on the wound with a clean cloth or sterile gauze. Do not lift the cloth to check; add another layer on top if blood soaks through. Do NOT remove objects embedded in a wound; pad around them. Call 911 or arrange immediate emergency transport.

For minor cuts and scrapes: Wash hands first, rinse with clean running water, and cover with a clean dressing. Seek care if redness spreads, swelling worsens, pus appears, or fever develops.

Reference: Philippine Red Cross / WHO First Aid guidance.', 'First Aid'),
  ('Understanding High Blood Pressure (Hypertension)', 'High blood pressure often has no early symptoms. Repeated readings of 140/90 mmHg or higher indicate elevated risk for stroke, heart disease, and kidney complications.

Daily habits: Reduce salt and processed food, eat more vegetables and fruit, stay physically active, avoid smoking, and take prescribed maintenance medicines consistently.

Seek emergency care for very high blood pressure accompanied by severe headache, chest pain, blurred vision, or one-sided weakness.

Reference: WHO / DOH Hypertension public guidance.', 'Chronic Care'),
  ('Tuberculosis (TB): Know the Signs', 'Tuberculosis (TB) is a curable bacterial infection affecting the lungs. Suspect TB for a cough lasting 2 weeks or longer, especially with coughing up blood, chest pain, weight loss, night sweats, or persistent fever.

Early screening (sputum testing and chest X-ray) and completing the full prescribed treatment course protect both the patient and household contacts.

Reference: WHO / DOH National TB Control public information.', 'Prevention'),
  ('Healthy Eating with Pinggang Pinoy', 'Pinggang Pinoy is a visual meal guide showing balanced portions on a plate:

- About half the plate: vegetables and fruit (Glow foods)
- About one-third: rice, root crops, or grains (Go foods)
- Remainder: fish, lean meat, egg, beans, or milk (Grow foods)
- Drink clean water instead of sugary beverages.

Reference: FNRI / DOH Nutritional Guidelines.', 'Nutrition'),
  ('Danger Signs During Pregnancy', 'Every pregnant woman should attend regular prenatal visits and seek emergency medical care RIGHT AWAY for:

- Vaginal bleeding
- Severe headache with blurred vision
- Sudden swelling of the face and hands
- Convulsions or fits
- High fever or severe abdominal pain
- Marked decrease in baby movements
- Water breaking before labor or difficulty breathing

Reference: WHO Safe Motherhood guidance.', 'First Aid')
) AS v(title, content, category);

-- 3) Emergency contacts (Real nationwide PH hotlines) ------------
INSERT INTO emergency_contacts (name, role, facility, phone, location, status, type) VALUES
  ('National Emergency Hotline', 'Police, fire, and medical dispatch (24/7)', 'Unified 911 Philippines', '911', 'Nationwide', 'Active', 'Emergency'),
  ('Philippine Red Cross', 'Blood, ambulance, and disaster response (24/7)', 'Philippine Red Cross Hotline', '143', 'Nationwide', 'Active', 'Emergency'),
  ('NDRRMC Operations Center', 'National disaster response and coordination (24/7)', 'NDRRMC', '(02) 8911-5061', 'Nationwide', 'Active', 'Emergency'),
  ('DOH Public Health Hotline', 'General public health inquiries', 'Department of Health', '(02) 8651-7800', 'Nationwide', 'Active', 'Government'),
  ('Bureau of Fire Protection', 'National fire and rescue assistance (24/7)', 'BFP National Headquarters', '(02) 8426-0219', 'Nationwide', 'Active', 'Emergency'),
  ('NCMH Mental Health Crisis Hotline', '24/7 crisis support and mental health assistance', 'National Center for Mental Health', '1553', 'Nationwide', 'Active', 'Emergency'),
  ('Philippine Coast Guard (Flood & Rescue)', 'Maritime, typhoon flood search and rescue (24/7)', 'Philippine Coast Guard Action Center', '(02) 8527-8481', 'Nationwide', 'Active', 'Emergency'),
  ('UP-PGH National Poison Management Center', '24/7 poisoning and toxic exposure emergency line', 'UP Philippine General Hospital', '(02) 8524-1078', 'Nationwide', 'Active', 'Hospital');

-- 4) Public health preparedness advisories -----------------------
INSERT INTO health_alerts (title, description, priority, status, area, date, source) VALUES
  ('Dengue Season Preparedness (DOH 5S)', 'Rainy weather increases mosquito breeding sites. Practice the 5S strategy: Search and destroy stagnant water, wear protective clothing, seek early consultation for fever, support community vector control, and sustain hydration.', 'High', 'Active', 'Nationwide', '2026-08-12', 'Public Health Reference (DOH 5S)'),
  ('Floodwater & Leptospirosis Safety', 'Avoid wading in floodwater during heavy rain. If exposure is unavoidable, wear boots and wash thoroughly with soap and clean water afterward. Consult a clinic promptly for fever or calf pain after flood contact.', 'High', 'Active', 'Nationwide', '2026-08-12', 'Public Health Reference (DOH / NDRRMC)'),
  ('Routine Childhood Immunization Reminder', 'Keep childhood vaccination cards updated and consult your local health station to catch up on missed routine doses.', 'Medium', 'Active', 'Nationwide', '2026-08-12', 'Public Health Reference (WHO / EPI)');

-- 5) Default Triage Configuration (General Guidance Scope) -------
INSERT INTO triage_config (data) VALUES (
  '{"schemaVersion": 2, "disclaimer": "TALA provides general community health guidance and symptom navigation only. It is not a medical diagnosis and does not replace evaluation by a licensed doctor, nurse, or emergency medical team. For severe, sudden, or life-threatening symptoms, call emergency services (911) or go to the nearest hospital immediately.", "ageGroups": [{"id": 1, "label": "Newborn", "rangeDesc": "0 – 28 days", "enabled": true}, {"id": 2, "label": "Infant", "rangeDesc": "1 – 11 months", "enabled": true}, {"id": 3, "label": "Young Child", "rangeDesc": "1 – 5 years", "enabled": true}, {"id": 4, "label": "Child", "rangeDesc": "6 – 12 years", "enabled": true}, {"id": 5, "label": "Adolescent", "rangeDesc": "13 – 17 years", "enabled": true}, {"id": 6, "label": "Adult", "rangeDesc": "18 – 59 years", "enabled": true}, {"id": 7, "label": "Elderly", "rangeDesc": "60 years and above", "enabled": true}], "userTypes": [{"id": 1, "label": "Resident / Caregiver", "description": "Checking symptoms for yourself or a family member", "enabled": true}, {"id": 2, "label": "Community Health Worker", "description": "Community volunteer assisting with health guidance", "enabled": true}, {"id": 3, "label": "Midwife / Nurse", "description": "Licensed clinician at a community health station", "enabled": false}, {"id": 4, "label": "Clinic Physician", "description": "Doctor assigned to a primary care facility", "enabled": false}], "redFlags": [{"id": 1, "symptom": "Unconscious or unresponsive", "severity": "Critical", "instruction": "Do not move. Call emergency services (911). Check airway and breathing."}, {"id": 2, "symptom": "Severe difficulty breathing or gasping", "severity": "Critical", "instruction": "Sit patient upright. Clear airway. Call emergency transport immediately."}, {"id": 3, "symptom": "Active seizure / convulsion", "severity": "Critical", "instruction": "Place on side. Do NOT restrain or put anything in mouth. Time the seizure. Call for help."}, {"id": 4, "symptom": "Severe bleeding that won''t stop", "severity": "Critical", "instruction": "Apply firm direct pressure with clean cloth. Elevate if limb. Arrange immediate transport."}, {"id": 5, "symptom": "Chest pain with sweating and arm/jaw pain", "severity": "Critical", "instruction": "Keep patient still and calm. Call emergency services immediately."}, {"id": 6, "symptom": "Signs of severe dehydration (sunken eyes, can''t drink, skin pinch very slow)", "severity": "High", "instruction": "Begin ORS immediately. Arrange transport to health facility for IV fluids."}, {"id": 7, "symptom": "High fever (>39°C) in child under 5 with danger signs", "severity": "High", "instruction": "Offer fluids, do tepid sponging, and seek urgent hospital evaluation. Do not delay."}, {"id": 8, "symptom": "Sudden severe headache with stiff neck and fever", "severity": "High", "instruction": "Do not wait. Refer immediately to hospital emergency care."}, {"id": 9, "symptom": "Snake or animal bite with swelling or difficulty breathing", "severity": "High", "instruction": "Keep patient still. Do NOT apply tourniquet or suck venom. Transport to hospital immediately."}, {"id": 10, "symptom": "Ingestion of poison or unknown substance", "severity": "High", "instruction": "Do NOT induce vomiting. Identify substance if possible. Call Poison Control or bring to ER immediately."}], "symptomClusters": [{"id": 1, "name": "Fever & Infection", "description": "Assessment questions for fever-related complaints", "questions": [{"id": 101, "question": "Temperature above 39°C (102.2°F)?", "yesBranch": {"label": "High Fever", "urgency": "Urgent", "action": "Give fluids and tepid sponge. Seek same-day clinical evaluation if fever persists or warning signs appear.", "target": {"type": "result", "urgency": "Urgent"}, "ageEscalations": [{"ageGroupIds": [1, 2], "urgency": "Emergency"}]}, "noBranch": {"label": "Check more", "urgency": "Non-Urgent", "action": "Proceed to check for rash or joint pain.", "target": {"type": "question", "questionId": 102}}}, {"id": 102, "question": "Fever with rash or joint pain?", "yesBranch": {"label": "Possible Dengue", "urgency": "Urgent", "action": "Avoid aspirin or ibuprofen. Sustain hydration and seek same-day clinical evaluation.", "target": {"type": "result", "urgency": "Urgent"}}, "noBranch": {"label": "Check duration", "urgency": "Non-Urgent", "action": "Check if fever is prolonged.", "target": {"type": "question", "questionId": 103}}}, {"id": 103, "question": "Fever lasting more than 7 days?", "yesBranch": {"label": "Prolonged Fever", "urgency": "Urgent", "action": "Refer to a primary care clinic or hospital for laboratory evaluation.", "target": {"type": "result", "urgency": "Urgent"}}, "noBranch": {"label": "Acute fever", "urgency": "Semi-Urgent", "action": "Continue hydration and monitoring. Seek clinic advice if symptoms worsen.", "target": {"type": "result", "urgency": "Semi-Urgent"}}}]}, {"id": 2, "name": "Respiratory", "description": "Assessment questions for breathing and cough complaints", "questions": [{"id": 201, "question": "Fast breathing for age group?", "yesBranch": {"label": "Possible Respiratory Infection", "urgency": "Urgent", "action": "Seek same-day medical assessment at a health facility.", "target": {"type": "result", "urgency": "Urgent"}}, "noBranch": {"label": "Check cough duration", "urgency": "Non-Urgent", "action": "Continue to check cough duration.", "target": {"type": "question", "questionId": 202}}}, {"id": 202, "question": "Cough lasting more than 2 weeks?", "yesBranch": {"label": "Persistent Cough", "urgency": "Urgent", "action": "Visit a clinic for TB screening and chest evaluation. Cover mouth when coughing.", "target": {"type": "result", "urgency": "Urgent"}}, "noBranch": {"label": "Check wheezing", "urgency": "Non-Urgent", "action": "Check for wheezing symptoms.", "target": {"type": "question", "questionId": 203}}}, {"id": 203, "question": "Wheezing or chest tightness?", "yesBranch": {"label": "Possible Airway Constriction", "urgency": "Semi-Urgent", "action": "Rest upright, use prescribed inhaler if available, and seek medical review if breathing worsens.", "target": {"type": "result", "urgency": "Semi-Urgent"}}, "noBranch": {"label": "No wheeze", "urgency": "Non-Urgent", "action": "Supportive rest and hydration. Follow up if symptoms persist.", "target": {"type": "result", "urgency": "Non-Urgent"}}}]}, {"id": 3, "name": "Gastrointestinal", "description": "Assessment questions for diarrhea, vomiting, and abdominal pain", "questions": [{"id": 301, "question": "Blood in stool?", "yesBranch": {"label": "Bloody Diarrhea", "urgency": "Urgent", "action": "Begin ORS hydration. Do not self-medicate with anti-diarrheals. Seek prompt medical evaluation.", "target": {"type": "result", "urgency": "Urgent"}}, "noBranch": {"label": "Check dehydration", "urgency": "Semi-Urgent", "action": "Check hydration level.", "target": {"type": "question", "questionId": 302}}}, {"id": 302, "question": "Signs of some dehydration (thirsty, restless, dry mouth)?", "yesBranch": {"label": "Moderate Dehydration", "urgency": "Semi-Urgent", "action": "Give frequent sips of ORS and monitor closely. Seek clinic care if vomiting or worsening.", "target": {"type": "result", "urgency": "Semi-Urgent"}}, "noBranch": {"label": "No dehydration", "urgency": "Non-Urgent", "action": "Give ORS after loose stools, maintain fluids and light meals, and monitor daily.", "target": {"type": "result", "urgency": "Non-Urgent"}}}]}, {"id": 4, "name": "Maternal Health", "description": "Assessment questions for pregnant and postpartum patients", "ageGroupIds": [5, 6], "questions": [{"id": 401, "question": "Vaginal bleeding during pregnancy?", "yesBranch": {"label": "Obstetric Emergency", "urgency": "Emergency", "action": "Rest on the left side and arrange immediate hospital emergency transfer.", "target": {"type": "result", "urgency": "Emergency"}}, "noBranch": {"label": "Check pre-eclampsia", "urgency": "Non-Urgent", "action": "Check for pre-eclampsia warning signs.", "target": {"type": "question", "questionId": 402}}}, {"id": 402, "question": "Severe headache with blurred vision and swelling?", "yesBranch": {"label": "Possible Pre-eclampsia", "urgency": "Emergency", "action": "Keep patient calm and resting. Seek immediate hospital evaluation.", "target": {"type": "result", "urgency": "Emergency"}}, "noBranch": {"label": "Routine pregnancy check", "urgency": "Non-Urgent", "action": "Follow routine prenatal care and attend scheduled checkups.", "target": {"type": "result", "urgency": "Non-Urgent"}}}]}], "resultConfigs": [{"urgency": "Emergency", "title": "Emergency: Immediate Care", "description": "Potentially life-threatening signs requiring immediate emergency hospital care", "defaultAction": "Call 911 or arrange the fastest safe transport to the nearest emergency room. Provide basic first aid while waiting.", "escalationNote": "Do not delay transport if breathing, consciousness, or bleeding worsens.", "color": "red", "timeframe": "Immediate", "followUp": "Continuous monitoring until emergency handoff"}, {"urgency": "Urgent", "title": "Urgent: Same-Day Clinical Review", "description": "Serious symptoms that should be evaluated by a doctor or nurse within hours", "defaultAction": "Visit a clinic, health center, or hospital emergency department within 4 hours. Keep patient hydrated and monitor warning signs.", "escalationNote": "If danger signs develop before arrival, call 911 immediately.", "color": "orange", "timeframe": "Within 4 hours", "followUp": "Re-check symptoms every 2 hours until evaluated"}, {"urgency": "Semi-Urgent", "title": "Semi-Urgent: Scheduled Clinic Visit", "description": "Symptoms needing professional medical review within 1 to 3 days", "defaultAction": "Schedule a consultation at a primary care clinic within 72 hours. Continue supportive home care and hydration.", "escalationNote": "Escalate to urgent care if fever rises, pain intensifies, or new warning signs appear.", "color": "amber", "timeframe": "Within 72 hours", "followUp": "Monitor symptoms daily"}, {"urgency": "Non-Urgent", "title": "Non-Urgent: Home Care Guidance", "description": "Mild symptoms manageable with supportive home care and observation", "defaultAction": "Rest, stay hydrated, and follow general public health care steps. Visit a clinic if symptoms do not improve.", "escalationNote": "If symptoms persist beyond 3 days or worsen, reassess or consult a clinician.", "color": "emerald", "timeframe": "5 to 7 days", "followUp": "Check recovery after 3 to 5 days"}]}'::jsonb
);

COMMIT;
