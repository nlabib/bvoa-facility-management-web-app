export type SurveyQuestion = {
  id: string;
  label: string;
  type: "text" | "number" | "date" | "select" | "textarea" | "checkboxes";
  options?: readonly string[];
  min?: number;
  max?: number;
};
export type SurveySection = { title: string; questions: SurveyQuestion[] };
const yesNo = ["No", "Yes"] as const;
export const otherSurveyGender = "Another Identity Not Listed";

export function isOtherSurveyGender(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === otherSurveyGender.toLowerCase();
}

/** Data-driven so the intake form can be amended without changing storage. */
export const surveySections: SurveySection[] = [
  {
    title: "Identity",
    questions: [
      { id: "firstName", label: "First Name", type: "text" },
      { id: "middleNames", label: "Middle Name(s)", type: "text" },
      { id: "lastName", label: "Last Name", type: "text" },
      { id: "preferredName", label: "Name You Go By", type: "text" },
      { id: "dateOfBirth", label: "Date of Birth", type: "date" },
      {
        id: "gender",
        label: "Gender",
        type: "select",
        options: [
          "Male",
          "Female",
          "Non-Binary",
          "Transgender Male",
          "Transgender Female",
          otherSurveyGender,
        ],
      },
      { id: "genderOther", label: "Another Gender Identity", type: "text" },
      {
        id: "ethnicity",
        label: "Ethnicity",
        type: "select",
        options: [
          "African American",
          "Asian",
          "Hispanic or Latino",
          "Pacific Islander",
          "White",
          "Multiracial",
        ],
      },
    ],
  },
  {
    title: "Health, Safety, and Service History",
    questions: [
      {
        id: "hospitalLast30Days",
        label: "Have you been to the hospital in the last 30 days?",
        type: "select",
        options: yesNo,
      },
      {
        id: "fleeingDomesticViolence",
        label: "Currently fleeing domestic violence?",
        type: "select",
        options: yesNo,
      },
      { id: "veteran", label: "Veteran?", type: "select", options: yesNo },
      {
        id: "militaryBranch",
        label: "What branch?",
        type: "select",
        options: [
          "Army/Army Reserves",
          "Army National Guard",
          "Air Force/Air Force Reserves",
          "Air National Guard",
          "Navy/Navy Reserves",
          "Marine Corps",
          "Coast Guard",
          "Space Force",
        ],
      },
      {
        id: "severeMentalIllness",
        label: "Severe mental illness?",
        type: "select",
        options: yesNo,
      },
      {
        id: "chronicSubstanceAbuse",
        label: "Chronic substance abuse?",
        type: "select",
        options: yesNo,
      },
      {
        id: "diabetes",
        label: "Diabetes? (If yes, what type?)",
        type: "select",
        options: ["No", "Type 1", "Type 2"],
      },
      { id: "physicalDisability", label: "Physical disability?", type: "select", options: yesNo },
      {
        id: "disabilityAffectsMovement",
        label: "Does your physical disability impair movement?",
        type: "select",
        options: yesNo,
      },
      {
        id: "mobilityDisabilityDetails",
        label: "Describe the movement-affecting disability or accommodation needed",
        type: "text",
      },
    ],
  },
  {
    title: "Background and Family",
    questions: [
      {
        id: "childhood",
        label: "Describe your childhood",
        type: "select",
        options: [
          "2 Biological Parents",
          "1 Biological Parent",
          "1 Biological Parent + 1 Non-Biological Parent",
          "2 Non-Biological Parents",
          "1 Non-Biological Parent",
          "Foster Care",
        ],
      },
      {
        id: "incarceration",
        label: "Have you ever been incarcerated for any reason?",
        type: "select",
        options: [
          "No",
          "Yes, Juvenile Incarceration",
          "Yes, Adult Incarceration",
          "Yes, Juvenile and Adult Incarceration",
        ],
      },
      {
        id: "relationshipStatus",
        label: "Relationship status",
        type: "select",
        options: ["Single", "Married"],
      },
      {
        id: "marriedGuestName",
        label: "If married to another guest, what is that guest's name?",
        type: "text",
      },
      { id: "childrenCount", label: "How many children do you have?", type: "number", min: 0 },
      {
        id: "childrenRelationship",
        label: "What is your relationship to them?",
        type: "select",
        options: ["I have custody", "I do not have custody", "They are adults"],
      },
      {
        id: "childrenAreGuests",
        label: "Are your children guests at Bigger Vision? If yes, what are their names?",
        type: "textarea",
      },
      {
        id: "parentGuests",
        label: "Are you a child of guests at Bigger Vision? If yes, what are their names?",
        type: "textarea",
      },
    ],
  },
  {
    title: "Homelessness History",
    questions: [
      {
        id: "currentHomelessYears",
        label: "Duration of Current Homeless Episode — Years",
        type: "number",
        min: 0,
      },
      {
        id: "currentHomelessMonths",
        label: "Duration of Current Homeless Episode — Months",
        type: "number",
        min: 0,
        max: 11,
      },
      {
        id: "homelessInstancesLast3Years",
        label: "How many unique instances have you been homeless in the last 3 years?",
        type: "number",
        min: 0,
      },
      {
        id: "totalHomelessYearsLast3",
        label: "Total Homelessness in the Last 3 Years — Years",
        type: "number",
        min: 0,
      },
      {
        id: "totalHomelessMonthsLast3",
        label: "Total Homelessness in the Last 3 Years — Months",
        type: "number",
        min: 0,
        max: 11,
      },
      {
        id: "lastPermanentResidenceCounty",
        label: "Last Permanent Residence — County",
        type: "text",
      },
      {
        id: "lastPermanentResidenceState",
        label: "Last Permanent Residence — State",
        type: "select",
        options: [
          "Alabama",
          "Alaska",
          "Arizona",
          "Arkansas",
          "California",
          "Colorado",
          "Connecticut",
          "Delaware",
          "Florida",
          "Georgia",
          "Hawaii",
          "Idaho",
          "Illinois",
          "Indiana",
          "Iowa",
          "Kansas",
          "Kentucky",
          "Louisiana",
          "Maine",
          "Maryland",
          "Massachusetts",
          "Michigan",
          "Minnesota",
          "Mississippi",
          "Missouri",
          "Montana",
          "Nebraska",
          "Nevada",
          "New Hampshire",
          "New Jersey",
          "New Mexico",
          "New York",
          "North Carolina",
          "North Dakota",
          "Ohio",
          "Oklahoma",
          "Oregon",
          "Pennsylvania",
          "Rhode Island",
          "South Carolina",
          "South Dakota",
          "Tennessee",
          "Texas",
          "Utah",
          "Vermont",
          "Virginia",
          "Washington",
          "West Virginia",
          "Wisconsin",
          "Wyoming",
        ],
      },
      {
        id: "stayWhenNotAtBiggerVision",
        label: "Where do you stay when not at Bigger Vision?",
        type: "textarea",
      },
    ],
  },
  {
    title: "Education, Employment, and Benefits",
    questions: [
      {
        id: "education",
        label: "Highest Completed Level of Education",
        type: "select",
        options: [
          "8th Grade or Below",
          "Some High School, No Diploma",
          "High School Diploma or GED",
          "Vocational Degree or Certificate",
          "Some College",
          "Associate's Degree",
          "4-Year College Degree",
          "Graduate Degree",
        ],
      },
      {
        id: "employment",
        label: "Current Employment Situation",
        type: "select",
        options: [
          "Unemployed; Not Looking",
          "Unemployed; Actively Looking",
          "Disabled; Unable to Work",
          "Asking Strangers for Money",
          "Part-Time",
          "Day Labor",
          "Employed; Looking for Additional Work",
          "Employed; Full-Time",
        ],
      },
      {
        id: "benefits",
        label: "Currently Receiving (Select All That Apply)",
        type: "checkboxes",
        options: [
          "CAPS",
          "Food Stamps/SNAP",
          "Medicaid",
          "Medicare",
          "SSI/SSDI",
          "Unemployment",
          "WIC",
        ],
      },
    ],
  },
];
