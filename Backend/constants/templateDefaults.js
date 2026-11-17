// Master fallback payloads for all templates to prevent rendering failures

const NSF_FACILITIES_DEFAULTS = {
  department: "School of Engineering",
  piName: "Dr.Jane Doe",
  buildingName: "Lamar Bruni Vergara Science Center (LBVSC)",
  majorLabEquipment: "custom-instrumented electronics and sensor workstation",
  fieldOfStudy: "embedded sensor systems and computational telemetry",
  smallerEquipment: "digital multimeters, oscilloscopes, function generators, and soldering stations",
  videoBehavioralEquipment: "high-speed digital imaging system with synchronized capture software",
  commonUseResources: "centralized autoclaves, cold storage, and chemical fume hoods",
  hasClinical: false,
  clinicalStatus: "Not Applicable",
  hasAnimal: false,
  animalStatus: "Not Applicable",
  officeLocation: "in LBVSC Room 312",
  officeComputerInfo: "high-performance Dell Precision workstations with network-attached backup storage",
  piMajorEquipment: "dedicated sensor calibration hardware and automated testing rigs",
  includeMicrobiology: false,
  includeHistology: false,
  includeBiologyCore: false,
  includeChemistryCore: false,
  includeGeneticsCore: false,
  includeElectronMicroscopy: false,
  collaboratingFaculty: "Smith and Gonzalez",
  numHighSchoolStudents: "0",
  numUndergraduateStudents: "4",
  numGraduateStudents: "2",
  primaryConference: "IEEE International Conference on Systems"
};

const EQUIPMENT_BOILERPLATE_DEFAULTS = {
  projectTitle: "Research Infrastructure & STEM Innovation Project",
  piName: "Dr. Jane Doe",
  department: "School of Engineering",
  includeCustomPiLab: false,
  customPiLabEquipment: "Dedicated PI research instrumentation and specialized testing workstations.",
  includeMicrobiology: true,
  includeBiologyCore: true,
  includeTissueCulture: true,
  includeHistology: true,
  includeChemistryCore: true,
  includeGeneticsCore: true,
  includeElectronMicroscopy: true,
  includeFieldSampling: true,
  includeGreenhouse: false,
  includeFishFacility: false,
  includeMouseFacility: false,
  includeChemicalEngineering: false,
  includeHPC: true,
  includeGeology: false,
  includeEngineeringLabs: false,
  includePetroleumLabs: false,
  includeLowFieldNMR: false,
  includeHighFieldNMR: true,
  includePhysicsLabs: false,
  includeAstronomy: false,
  includeBrainCognition: false,
  includeHealthWellness: false,
  includeNursingLabs: false,
  includeCommunicationDisorders: false,
  includeCounselingCenter: false,
  includeCatiLab: false,
  includeKlrnStudio: false,
  includeSharedFacilities: true,
  includeInstitutionalSupport: true,
  includeKillamLibrary: true,
  postAwardExperienceYears: "19",
  annualAwardVolume: "19",
  libraryTitlesCount: "1,106,440",
  electronicPeriodicalsCount: "78,363",
  databaseCount: "252",
  includeDatabaseAppendix: false
};

const INSTITUTIONAL_BOILERPLATE_DEFAULTS = {
  templateUpdatedDate: "6/2026",
  includeDeiStatement: false, // Default false for Texas SB 17 state compliance; true for federal grants
  totalStudentsApprox: "8,900",
  totalFacultyResearchAwarded: "3.1",
  presidentialAwardTotal: "1,442,461",
  restrictedExternalAwards: "9.2",
  restrictedAwardsFY: "2023",
  urgUrdaAwarded: "3,058,714",
  urgUrdaExternalGenerated: "13,968,373",
  actOnIdeasStudentsSupported: "180",
  totalStartupAwards: "9,216,086",
  researchAwardsFY: "2023",
  postAwardExperienceYears: "20",
  annualAwardVolume: "19",
  enrollmentDataYear: "2025",
  totalEnrollmentCount: "9,137",
  totalUndergradCount: "7,212",
  totalUndergradPct: "78.9",
  totalBioBehavioralCount: "1,189",
  totalBioBehavioralPct: "16.5",
  totalMastersCount: "1,890",
  totalMastersPct: "20.7",
  totalGradBioBehavioralCount: "54",
  totalGradBioBehavioralPct: "2.9",
  phdCount: "35",
  phdPct: "0.4",
  bioMajorCount: "613",
  bioMajorPct: "8.5",
  chemMajorCount: "44",
  chemMajorPct: "0.6",
  sysEngMajorCount: "169",
  sysEngMajorPct: "2.3",
  preEngMajorCount: "49",
  preEngMajorPct: "0.7",
  compEngMajorCount: "302",
  compEngMajorPct: "4.2",
  petEngMajorCount: "70",
  petEngMajorPct: "1.0",
  mathMajorCount: "67",
  mathMajorPct: "0.9",
  gradEnrollmentEndYear: "2025",
  phdMdTotal: "9",
  dvmPharmDTotal: "7",
  mdDdsTotal: "54",
  fticProfileYear: "24",
  fticProfileUpdateDate: "02/10/2025",
  engGradDataAvailabilityNote: "and no data is available yet",
  irReportFallYear: "2024",
  enrollmentYear: "2025",
  globalPartnerCountriesCount: "29",
  pellEligiblePct: "68",
  firstGenUndergradPct: "61.4",
  firstTimeFreshmenCount: "981",
  transferStudentsCount: "502",
  domicileStatesCount: "26",
  texasStudentsPct: "97.4",
  otherStatesPct: "0.7",
  foreignStudentsPct: "1.9",
  foreignCountriesCount: "37",
  earlyCollegeCount: "479",
  facultyDemographicsYear: "2025",
  enrollmentIncreasePct: "2.2",
  priorEnrollmentYear: "2024",
  tenuredProfPct: "34.4",
  assocLibrarianPct: "0.4",
  adjunctProfPct: "42.4",
  instructorFacultyPct: "20.9",
  gradAssistantsPct: "0.8",
  nonTenureLibrarianPct: "1.0",
  facultyStudentRatio: "21",
  customResearchSubspecialties: "biomedical sciences, environmental chemistry, data science, and systems engineering",
  includeDemographicTablesAppendix: true,
  bioCohortRows: [
    { cohortYear: "2018", headCount: "205", contYr2: "83.41", contYr3: "74.15", contYr4: "58.05", gradYr4: "32.2", gradYr5: "49.76", gradYr6: "54.63" },
    { cohortYear: "2019", headCount: "173", contYr2: "77.46", contYr3: "65.32", contYr4: "54.34", gradYr4: "31.79", gradYr5: "45.66", gradYr6: "" },
    { cohortYear: "2020", headCount: "176", contYr2: "78.98", contYr3: "68.75", contYr4: "56.25", gradYr4: "43.18", gradYr5: "", gradYr6: "" },
    { cohortYear: "2021", headCount: "134", contYr2: "85.07", contYr3: "71.64", contYr4: "59.70", gradYr4: "", gradYr5: "", gradYr6: "" },
    { cohortYear: "2022", headCount: "135", contYr2: "77.78", contYr3: "68.89", contYr4: "", gradYr4: "", gradYr5: "", gradYr6: "" },
    { cohortYear: "2023", headCount: "176", contYr2: "80.34", contYr3: "", contYr4: "", gradYr4: "", gradYr5: "", gradYr6: "" },
    { cohortYear: "2024", headCount: "167", contYr2: "", contYr3: "", contYr4: "", gradYr4: "", gradYr5: "", gradYr6: "" }
  ],
  sysCohortRows: [
    { cohortYear: "2018", headCount: "38", contYr2: "76.32", contYr3: "44.74", contYr4: "44.74", gradYr4: "21.05", gradYr5: "31.58", gradYr6: "31.58" }
  ],
  compCohortRows: [
    { cohortYear: "2020", headCount: "7", contYr2: "42.86", contYr3: "42.86", contYr4: "42.86", gradYr4: "14.29", gradYr5: "", gradYr6: "" }
  ],
  petCohortRows: [
    { cohortYear: "2020", headCount: "0", contYr2: "", contYr3: "", contYr4: "", gradYr4: "", gradYr5: "", gradYr6: "" }
  ],
  mathCohortRows: [
    {
      cohortYear: "2018", headCount: "14", contYr2: "78.57", contYr3: "64.29", contYr4: "57.14", gradYr4: "28.57", gradYr5: "42.86", gradYr6: "50.00"
    }
  ],
  chemCohortRows: [
    {
      cohortYear: "2018", headCount: "18", contYr2: "72.22", contYr3: "55.56", contYr4: "50.00", gradYr4: "22.22", gradYr5: "38.89", gradYr6: "44.44"
    }
  ],
};

const DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS = {
  // Narrative & Census 2023 ACS 5-Year Estimates (Webb County & Laredo)
  censusYear: "2023",
  webbPopulation: "267,117",
  webbHispanicPct: "95.2",
  webbOver18Pct: "69.5",
  webbUnder5Pct: "7.8",
  webbUnder18Pct: "30.5",
  webbPerCapitaIncome: "24,631",
  txPerCapitaIncome: "39,446",
  webbPovertyRate: "21.3",
  txPovertyRate: "13.8",
  natPovertyRate: "12.4",
  webbHsGradPct: "70.3",
  txHsGradPct: "85.6",
  natHsGradPct: "89.4",
  webbBachDegreePct: "19.9",
  txBachDegreePct: "33.1",
  natBachDegreePct: "35.0",
  laredoPopulation: "256,153",
  laredoHispanicPct: "95.5",
  laredoUnder18Pct: "30.3",
  laredoPovertyRate: "21.0",
  laredoPerCapitaIncome: "24,408",
  natPerCapitaIncome: "43,289",
  limitedEnglishPct: "26.8",

  // Educational Attainment Table (Webb County Population 25+ - 2023 ACS Table S1501)
  pop25OverCount: "157,412",
  lessThan9thCount: "26,288",
  lessThan9thPct: "16.7",
  grades9To12Count: "20,464",
  grades9To12Pct: "13.0",
  hsGradCount: "40,770",
  hsGradPct: "25.9",
  someCollegeCount: "27,862",
  someCollegePct: "17.7",
  associatesCount: "10,704",
  associatesPct: "6.8",
  bachelorsCount: "22,352",
  bachelorsPct: "14.2",
  gradDegreeCount: "8,972",
  gradDegreePct: "5.7",

  // Table 1: Regional K-12 & Higher Ed Demographics (TEA TAPR 2023-24, IPEDS & IR)
  stateEconDis: "62.3%",
  stateAtRisk: "53.2%",
  stateBilingual: "24.4%",
  stateMinority: "74.3%",
  lisdEconDis: "96.4%",
  lisdAtRisk: "73.1%",
  lisdBilingual: "61.8%",
  lisdMinority: "99.6%",
  uisdEconDis: "76.8%",
  uisdAtRisk: "56.4%",
  uisdBilingual: "39.5%",
  uisdMinority: "98.9%",
  lcEconDis: "64.0%",
  lcMinority: "96.2%",
  tamiuEconDis: "68.0%",
  tamiuMinority: "95.4%",

  // Table 2: SAT and ACT Comparison (2023 vs. 2024)
  priorExamYear: "2023",
  recentExamYear: "2024",
  satTamiuRecent: "1,370",
  satStateRecent: "285,412",
  satStateHispRecent: "132,108",
  satNationRecent: "1,973,891",
  satNationHispRecent: "481,920",
  satRwTamiu: "521.0",
  satRwState: "493",
  satRwStateHisp: "466",
  satRwNation: "519",
  satRwNationHisp: "480",
  satMathTamiu: "494.5",
  satMathState: "476",
  satMathStateHisp: "449",
  satMathNation: "505",
  satMathNationHisp: "458",
  actTamiuRecent: "1,370",
  actStateRecent: "1,392,410",
  actStateHispRecent: "39,115",
  actNationRecent: "1,374,791",
  actNationHispRecent: "238,412",
  actCompTamiu: "18.0",
  actCompState: "19.2",
  actCompStateHisp: "17.1",
  actCompNation: "19.4",
  actCompNationHisp: "17.3",

  // Section IV: National STEM Underrepresented Minority Statistics (NCES IPEDS)
  teaReportYear: "2023-2024",
  postsecEnrollYear: "2022",
  postsecHispPct: "21.1",
  postbacMinorityPct: "28.4",
  postbacYear: "2022",
  stemDegreeYear: "2021-2022",
  stemDegreeYearRange: "2012-2023",
  stemDegreeMinorityPct: "25.8",

  // Race/Ethnicity Table Loop (NCES Digest Table 318.45)
  degreeRows: [
    {
      degreeLevel: "Certificates",
      black: "14.2%",
      hispanic: "21.6%",
      nativeAmerican: "0.9%",
      pacificIslander: "0.3%",
      asian: "6.4%",
      white: "51.8%"
    },
    {
      degreeLevel: "Associate's",
      black: "11.1%",
      hispanic: "23.4%",
      nativeAmerican: "0.8%",
      pacificIslander: "0.3%",
      asian: "8.2%",
      white: "51.4%"
    },
    {
      degreeLevel: "Bachelor's",
      black: "7.8%",
      hispanic: "14.5%",
      nativeAmerican: "0.4%",
      pacificIslander: "0.2%",
      asian: "15.1%",
      white: "57.2%"
    },
    {
      degreeLevel: "Master's",
      black: "7.1%",
      hispanic: "9.4%",
      nativeAmerican: "0.3%",
      pacificIslander: "0.1%",
      asian: "14.8%",
      white: "41.2%"
    },
    {
      degreeLevel: "Doctor's",
      black: "5.4%",
      hispanic: "7.2%",
      nativeAmerican: "0.3%",
      pacificIslander: "0.1%",
      asian: "11.9%",
      white: "45.6%"
    }
  ]
};

const NASA_BIOSKETCH_DEFAULTS = {
  piName: "Dr. Jane Doe",
  orcidId: "0000-0002-1825-0097",
  positionTitle: "Associate Professor of Engineering",
  organizationName: "Texas A&M International University",
  organizationLocation: "Laredo, TX, USA",
  degrees: [
    {
      orgName: "Texas A&M International University",
      location: "Laredo, TX",
      degreeReceived: "B.S.",
      fieldOfStudy: "Systems Engineering",
      startYear: "2014",
      endYear: "2018"
    },
    {
      orgName: "Texas A&M University",
      location: "College Station, TX",
      degreeReceived: "Ph.D.",
      fieldOfStudy: "Electrical and Computer Engineering",
      startYear: "2018",
      endYear: "2022"
    }
  ],
  appointments: [
    {
      startYear: "2022",
      endYear: "Present",
      title: "Associate Professor",
      organization: "Texas A&M International University",
      location: "Laredo, TX"
    },
    {
      startYear: "2018",
      endYear: "2022",
      title: "Graduate Research Assistant",
      organization: "Texas A&M University",
      location: "College Station, TX"
    }
  ],
  products: [
    {
      authors: "Doe, J., Smith, R., & Gonzalez, M.",
      pubYear: "2025",
      title: "Autonomous Sensor Telemetry in Subtropical Climates",
      source: "IEEE Transactions on Aerospace and Electronic Systems",
      url: "https://doi.org/10.1109/TAES.2025.1012345"
    }
  ],
  signatureName: "Jane Doe",
  certificationDate: new Date().toLocaleDateString('en-US')
};

module.exports = {
  NSF_FACILITIES_DEFAULTS,
  EQUIPMENT_BOILERPLATE_DEFAULTS,
  INSTITUTIONAL_BOILERPLATE_DEFAULTS,
  DEMOGRAPHICS_WEBB_COUNTY_DEFAULTS,
  NASA_BIOSKETCH_DEFAULTS
};