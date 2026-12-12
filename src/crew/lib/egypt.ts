/**
 * Egypt's 27 governorates and the main cities and districts in each, for the
 * checkout's address dropdowns. The governorate names match the API's list
 * (backend/app/core/egypt.py), which refuses anything else. A city that isn't
 * listed can still be typed ("Somewhere else").
 */
export const GOVERNORATES: Record<string, string[]> = {
  Cairo: [
    "Nasr City",
    "Heliopolis",
    "New Cairo",
    "Maadi",
    "Zamalek",
    "Downtown",
    "Mokattam",
    "Shubra",
    "Ain Shams",
    "El Marg",
    "Helwan",
    "Shorouk",
    "Madinaty",
    "Rehab",
    "Garden City",
    "Abbassia",
    "Dar El Salam",
    "Zahraa El Maadi",
  ],
  Giza: [
    "Dokki",
    "Mohandessin",
    "Agouza",
    "Haram",
    "Faisal",
    "Imbaba",
    "6th of October",
    "Sheikh Zayed",
    "Hadayek El Ahram",
    "Boulaq El Dakrour",
    "Omraneya",
    "Warraq",
    "Badrashin",
    "Hawamdeya",
  ],
  Alexandria: [
    "Smouha",
    "Sidi Gaber",
    "Miami",
    "Montaza",
    "Sporting",
    "Stanley",
    "Roushdy",
    "Gleem",
    "Mandara",
    "Agami",
    "Borg El Arab",
    "Downtown (Raml Station)",
    "Moharam Bek",
    "Asafra",
  ],
  Qalyubia: [
    "Banha",
    "Shubra El Kheima",
    "Qalyub",
    "Obour",
    "Khanka",
    "Toukh",
    "Qaha",
    "Kafr Shukr",
    "Shibin El Qanater",
  ],
  Sharqia: [
    "Zagazig",
    "10th of Ramadan",
    "Belbeis",
    "Minya El Qamh",
    "Abu Hammad",
    "Faqous",
    "Hihya",
    "Abu Kabir",
    "Diyarb Negm",
  ],
  Dakahlia: [
    "Mansoura",
    "Talkha",
    "Mit Ghamr",
    "Aga",
    "Sherbin",
    "Belqas",
    "Dekernes",
    "El Senbellawein",
    "Manzala",
  ],
  Gharbia: [
    "Tanta",
    "El Mahalla El Kubra",
    "Kafr El Zayat",
    "Zefta",
    "Samanoud",
    "Santa",
    "Basyoun",
  ],
  Monufia: [
    "Shebin El Kom",
    "Sadat City",
    "Menouf",
    "Ashmoun",
    "Quesna",
    "Tala",
    "Bagour",
    "Birket El Sab",
  ],
  Beheira: [
    "Damanhour",
    "Kafr El Dawwar",
    "Rashid",
    "Edku",
    "Abu El Matamir",
    "Kom Hamada",
    "Wadi El Natrun",
    "Etay El Barud",
  ],
  "Kafr El Sheikh": [
    "Kafr El Sheikh",
    "Desouk",
    "Baltim",
    "Fuwwah",
    "Sidi Salem",
    "Qallin",
    "Biyala",
  ],
  Damietta: [
    "Damietta",
    "New Damietta",
    "Ras El Bar",
    "Faraskur",
    "Kafr Saad",
    "Zarqa",
  ],
  "Port Said": ["Port Said", "Port Fouad", "El Arab", "El Zohour", "El Manakh"],
  Ismailia: ["Ismailia", "Fayed", "El Qantara", "Abu Suwir", "El Tal El Kebir"],
  Suez: ["Suez", "Ain Sokhna", "Arbaeen", "Ataqa", "Faisal (Suez)"],
  "North Sinai": ["Arish", "Sheikh Zuweid", "Rafah", "Bir El Abd"],
  "South Sinai": [
    "Sharm El Sheikh",
    "Dahab",
    "El Tor",
    "Nuweiba",
    "Saint Catherine",
    "Ras Sudr",
  ],
  "Red Sea": [
    "Hurghada",
    "El Gouna",
    "Safaga",
    "El Quseir",
    "Marsa Alam",
    "Ras Gharib",
  ],
  Faiyum: ["Faiyum", "New Faiyum", "Sennuris", "Ibshaway", "Tamiya", "Itsa"],
  "Beni Suef": [
    "Beni Suef",
    "New Beni Suef",
    "El Wasta",
    "Nasser",
    "Ehnasia",
    "Biba",
    "Fashn",
  ],
  Minya: [
    "Minya",
    "New Minya",
    "Mallawi",
    "Samalut",
    "Beni Mazar",
    "Maghagha",
    "Abu Qurqas",
    "Deir Mawas",
  ],
  Asyut: [
    "Asyut",
    "New Asyut",
    "Dairut",
    "Manfalut",
    "Abnub",
    "El Qusiya",
    "Abu Tig",
  ],
  Sohag: [
    "Sohag",
    "New Sohag",
    "Akhmim",
    "Girga",
    "Tahta",
    "El Maragha",
    "El Balyana",
  ],
  Qena: ["Qena", "Nag Hammadi", "Qus", "Dishna", "Abu Tesht", "Farshut"],
  Luxor: ["Luxor", "Esna", "Armant", "El Tod", "El Bayadiya"],
  Aswan: ["Aswan", "Kom Ombo", "Edfu", "Daraw", "Abu Simbel", "Nasr El Nuba"],
  "New Valley": ["Kharga", "Dakhla", "Farafra", "Baris"],
  Matrouh: [
    "Marsa Matrouh",
    "El Alamein",
    "New Alamein",
    "El Dabaa",
    "Sidi Barrani",
    "Siwa",
    "El Hammam",
  ],
};

export const GOVERNORATE_NAMES = Object.keys(GOVERNORATES);

/** Best match for a free-text governorate name (e.g. from the map lookup). */
export function matchGovernorate(text: string): string | undefined {
  const clean = text
    .toLowerCase()
    .replace(/governorate|محافظة/g, "")
    .replace(/[^a-z ]/g, "")
    .trim();
  if (!clean) return undefined;
  const aliases: Record<string, string> = {
    "al qahirah": "Cairo",
    "al jizah": "Giza",
    "al iskandariyah": "Alexandria",
    alexandria: "Alexandria",
    "kafr ash shaykh": "Kafr El Sheikh",
    "kafr elsheikh": "Kafr El Sheikh",
    "al buhayrah": "Beheira",
    behira: "Beheira",
    fayoum: "Faiyum",
    fayyum: "Faiyum",
    "al minufiyah": "Monufia",
    menofia: "Monufia",
    "al gharbiyah": "Gharbia",
    "ad daqahliyah": "Dakahlia",
    "ash sharqiyah": "Sharqia",
    "al qalyubiyah": "Qalyubia",
    matruh: "Matrouh",
    "marsa matruh": "Matrouh",
    "al wadi al jadid": "New Valley",
    "al bahr al ahmar": "Red Sea",
    "janub sina": "South Sinai",
    "shamal sina": "North Sinai",
    "bur said": "Port Said",
    "al ismailiyah": "Ismailia",
    "as suways": "Suez",
    dumyat: "Damietta",
    "bani suwayf": "Beni Suef",
    "al minya": "Minya",
    asyut: "Asyut",
    assiut: "Asyut",
    suhaj: "Sohag",
    qina: "Qena",
    "al uqsur": "Luxor",
  };
  if (aliases[clean]) return aliases[clean];
  return GOVERNORATE_NAMES.find(
    (name) =>
      clean.includes(name.toLowerCase()) || name.toLowerCase().includes(clean),
  );
}

/**
 * An Egyptian mobile number, typed any common way: 010 1234 5678,
 * 01012345678, +20 10 1234 5678, 0020 10..., 20 10.... Returns the
 * national form (01XXXXXXXXX) or null.
 */
export function egyptianMobile(value: string): string | null {
  const digits = value.replace(/[^\d+]/g, "").replace(/^\+/, "");
  const national = digits.startsWith("0020")
    ? `0${digits.slice(4)}`
    : digits.startsWith("20") && digits.length === 12
      ? `0${digits.slice(2)}`
      : digits.length === 10 && digits.startsWith("1")
        ? `0${digits}`
        : digits;
  return /^01[0125]\d{8}$/.test(national) ? national : null;
}

/** 01012345678 -> "+20 10 1234 5678" (how the order and courier get it). */
export function internationalMobile(national: string): string {
  const rest = national.slice(1);
  return `+20 ${rest.slice(0, 2)} ${rest.slice(2, 6)} ${rest.slice(6)}`;
}

/** As typed into the field: groups of 3-4-4 for readability. */
export function formatMobileInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return [digits.slice(0, 3), digits.slice(3, 7), digits.slice(7)]
    .filter(Boolean)
    .join(" ");
}
