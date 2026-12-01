// Seed data for the demo: one hospital, six OPD departments, eight doctors, thirty patients
// already in today's queue across all five languages. Rooms match server/rules.js.
//
// General Medicine is set up for the Kannada demo patient (she gets GM-030): six people wait
// ahead of her, so one "Call next" brings her to 5 ahead, three more to 2 ahead, then her turn.

export const DEPARTMENTS = [
  { name: "General Medicine", prefix: "GM", room: "OPD Block A · Room 4" },
  { name: "Paediatrics", prefix: "PD", room: "OPD Block B · Room 7" },
  { name: "Orthopaedics", prefix: "OR", room: "OPD Block A · Room 9" },
  { name: "ENT", prefix: "EN", room: "OPD Block B · Room 11" },
  { name: "Ophthalmology", prefix: "EY", room: "OPD Block B · Room 12" },
  { name: "Obstetrics & Gynaecology", prefix: "OG", room: "OPD Block C · Room 6" },
];

export const DOCTORS = [
  { name: "Dr. A. Rao", dept: "General Medicine" },
  { name: "Dr. S. Iyer", dept: "General Medicine" },
  { name: "Dr. K. Reddy", dept: "General Medicine" },
  { name: "Dr. M. Fernandes", dept: "Paediatrics" },
  { name: "Dr. P. Gowda", dept: "Orthopaedics" },
  { name: "Dr. R. Khan", dept: "ENT" },
  { name: "Dr. L. Menon", dept: "Ophthalmology" },
  { name: "Dr. V. Lakshmi", dept: "Obstetrics & Gynaecology" },
];

// [token, name, age, lang, status, summary, arrived (min ago), called (min ago, if seen)]
const ROWS = {
  "General Medicine": [
    ["GM-020", "Shanthi K", 52, "ta", "done", "52 F, sugar review. Medicines continued.", 170, 118],
    ["GM-021", "Manjunath B", 47, "kn", "done", "47 M, loose motions for 1 day. Given ORS.", 150, 96],
    ["GM-022", "Ravi Kumar", 34, "te", "consult", "34 M, cough and fever for 5 days. No known allergies.", 80, 9],
    ["GM-023", "Fathima Begum", 58, "hi", "vitals", "58 F, known BP patient, headache for 2 days. Sent for BP check.", 70],
    ["GM-024", "Selvi R", 41, "ta", "waiting", "41 F, right knee pain for 2 weeks. No known allergies.", 60],
    ["GM-025", "Venkatesh N", 66, "te", "waiting", "66 M, cough for 10 days, smoker.", 52],
    ["GM-026", "Anitha S", 29, "kn", "waiting", "29 F, 4 months pregnant, fever since yesterday.", 45],
    ["GM-027", "Mohammed Irfan", 38, "hi", "waiting", "38 M, stomach pain and acidity for 1 week.", 38],
    ["GM-028", "Kavitha P", 33, "en", "waiting", "33 F, headache and body pain for 2 days.", 30],
    ["GM-029", "Ramesh Gowda", 71, "kn", "waiting", "71 M, BP review, giddiness since morning.", 22],
  ],
  Paediatrics: [
    ["PD-011", "Baby of Divya", 2, "ta", "done", "2 y, fever and cold for 2 days.", 120, 85],
    ["PD-012", "Arjun", 7, "kn", "consult", "7 y M, vomiting since morning.", 55, 6],
    ["PD-013", "Sana", 4, "hi", "waiting", "4 y F, cough and wheeze for 3 days.", 40],
    ["PD-014", "Lohith", 9, "te", "waiting", "9 y M, fever with rash for 2 days.", 28],
    ["PD-015", "Kiran", 1, "te", "waiting", "1 y M, loose motions since morning.", 12],
  ],
  Orthopaedics: [
    ["OR-031", "Gopal Rao", 63, "te", "done", "63 M, low back pain for 1 month.", 140, 70],
    ["OR-032", "Susheela", 58, "kn", "consult", "58 F, both knees pain, worse on stairs.", 95, 11],
    ["OR-033", "Prakash", 26, "en", "waiting", "26 M, wrist swelling after a fall yesterday.", 50],
    ["OR-034", "Meenakshi", 69, "ta", "waiting", "69 F, shoulder pain for 3 weeks.", 41],
    ["OR-035", "Faisal", 40, "hi", "waiting", "40 M, neck pain for 2 weeks.", 18],
  ],
  ENT: [
    ["EN-008", "Imran Pasha", 31, "hi", "done", "31 M, sore throat for 4 days.", 90, 62],
    ["EN-009", "Pavithra", 22, "kn", "waiting", "22 F, ear discharge for 1 week.", 35],
    ["EN-010", "Suresh", 45, "ta", "waiting", "45 M, blocked nose and sinus pain.", 25],
    ["EN-011", "Babu", 52, "ta", "noshow", "52 M, hearing loss, left ear.", 100],
  ],
  Ophthalmology: [
    ["EY-015", "Nagaraj", 74, "kn", "done", "74 M, blurred vision, cataract review.", 110, 74],
    ["EY-016", "Lakshmi Devi", 61, "te", "waiting", "61 F, red eye and watering for 2 days.", 33],
    ["EY-017", "Rahul", 19, "en", "waiting", "19 M, eye hit by a cricket ball, no bleeding.", 15],
  ],
  "Obstetrics & Gynaecology": [
    ["OG-005", "Priya", 27, "ta", "done", "27 F, 6 months pregnant, routine check.", 130, 88],
    ["OG-006", "Roopa", 31, "kn", "consult", "31 F, 3 months pregnant, vomiting.", 75, 4],
    ["OG-007", "Sunita", 24, "hi", "waiting", "24 F, irregular periods for 3 months.", 20],
  ],
};

/** Today's queue as patient objects. `order` is arrival order; minutes become timestamps. */
export function seedQueue(now = Date.now()) {
  const out = [];
  let order = 0;
  for (const [dept, rows] of Object.entries(ROWS)) {
    for (const [token, name, age, lang, status, summary, arrived, called] of rows) {
      out.push({
        id: `s-${token}`,
        seeded: true,
        token,
        name,
        age,
        lang,
        status,
        dept,
        summary,
        order: order++,
        arrivedAt: now - arrived * 60_000,
        calledAt: called != null ? now - called * 60_000 : null,
        prio: null,
      });
    }
  }
  return out;
}

/** Next free token number per department prefix, following the seeded ones. */
export function seedCounters(queue) {
  const c = { EM: 3 };
  for (const p of queue) {
    const [prefix, n] = p.token.split("-");
    c[prefix] = Math.max(c[prefix] || 0, Number(n) + 1);
  }
  return c;
}
