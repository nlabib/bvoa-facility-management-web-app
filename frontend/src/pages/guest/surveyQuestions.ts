
export type SurveyQuestion = {
  id: string;
  label: string;
  type: "text" | "number" | "select" | "textarea";
  options?: readonly string[];
  min?: number;
  max?: number;
};

export type SurveySection = {
  title: string;
  questions: SurveyQuestion[];
};

// Initial questions based on documented client feedback.
// Exact wording and answer choices are pending confirmation.
export const surveySections: SurveySection[] = [
  {
    title: "Background and Demographics",
    questions: [
      {
        id: "placeOfOrigin",
        label: "Where are you originally from?",
        type: "text",
      },
      {
        id: "monthsInAthens",
        label: "Approximately how many months have you lived in Athens?",
        type: "number",
        min: 0,
      },
    ],
  },
  {
    title: "Homelessness History",
    questions: [
      {
        id: "firstHomelessYear",
        label: "What year did you first experience homelessness?",
        type: "number",
        min: 1900,
        max: new Date().getFullYear(),
      },
      {
        id: "homelessMonths",
        label: "Approximately how many months have you experienced homelessness in total?",
        type: "number",
        min: 0,
      },
      {
        id: "homelessEpisodes",
        label: "How many times have you experienced homelessness?",
        type: "number",
        min: 0,
      },
      {
        id: "previousResidence",
        label: "Where were you living before your current period of homelessness?",
        type: "text",
      },
    ],
  },
  {
    title: "Education and Employment",
    questions: [
      {
        id: "parentEducation",
        label: "What is the highest level of education completed by either parent?",
        type: "select",
        options: [
          "Less than high school",
          "High school diploma or GED",
          "Some college",
          "Associate degree",
          "Bachelor's degree",
          "Graduate degree",
          "Unknown",
          "Prefer not to answer",
        ],
      },
      {
        id: "guestEducation",
        label: "What is your highest level of education?",
        type: "select",
        options: [
          "Less than high school",
          "High school diploma or GED",
          "Some college",
          "Associate degree",
          "Bachelor's degree",
          "Graduate degree",
          "Prefer not to answer",
        ],
      },
      {
        id: "employmentStatus",
        label: "What is your current employment status?",
        type: "select",
        options: [
          "Employed full-time",
          "Employed part-time",
          "Unemployed",
          "Retired",
          "Unable to work",
          "Other",
          "Prefer not to answer",
        ],
      },
    ],
  },
  {
    title: "Health and Accessibility",
    questions: [
      {
        id: "accessibilityNeeds",
        label: "Do you have any accessibility or mobility needs?",
        type: "textarea",
      },
      {
        id: "personalCareNeeds",
        label: "Do you have any additional personal care needs?",
        type: "textarea",
      },
    ],
  },
  {
    title: "Military Service",
    questions: [
      {
        id: "veteranStatus",
        label: "Have you served in the military?",
        type: "select",
        options: [
          "Yes",
          "No",
          "Prefer not to answer",
        ],
      },
    ],
  },
  {
    title: "Additional Information",
    questions: [
      {
        id: "benefits",
        label: "What benefits or assistance do you currently receive?",
        type: "textarea",
      },
    ],
  },
];
