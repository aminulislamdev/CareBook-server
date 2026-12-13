// Development seed data. All doctors, emails, and phone numbers are fictional.
export type SeedDoctorVerification = "verified" | "pending" | "rejected";
export type SeedDoctorProfileStatus = "active" | "pending" | "suspended";

export type SeedDoctor = {
  index: number;
  name: string;
  email: string;
  phone: string;
  specialties: string[];
  clinic: string | null;
  bookingMode: "instant" | "approval";
  consultationFeeMinor: number;
  verificationStatus: SeedDoctorVerification;
  rejectionReason: string | null;
  profileStatus: SeedDoctorProfileStatus;
  bio: string;
  qualifications: Array<{ degree: string; institution: string | null; year: number | null }>;
  independentPractice: {
    name: string;
    address: {
      line1: string;
      area: string;
      city: string;
      district: string;
      postalCode: string;
    };
    contactPhone: string;
  } | null;
};

export const seedDoctors: SeedDoctor[] = [
  {
    index: 1,
    name: "Dr. Nusrat Rahman",
    email: "seed.doctor.01@forcarebook.test",
    phone: "+8801700000001",
    specialties: ["Cardiology", "General Medicine"],
    clinic: "Greenview Medical Center",
    bookingMode: "instant",
    consultationFeeMinor: 120000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Cardiologist focused on preventive heart care and hypertension management.",
    qualifications: [
      { degree: "MBBS", institution: "Dhaka Medical College", year: 2012 },
      { degree: "MD (Cardiology)", institution: "BSMMU", year: 2018 }
    ],
    independentPractice: null
  },
  {
    index: 2,
    name: "Dr. Farhana Islam",
    email: "seed.doctor.02@forcarebook.test",
    phone: "+8801700000002",
    specialties: ["Dermatology"],
    clinic: "Labaid Specialized Hospital",
    bookingMode: "approval",
    consultationFeeMinor: 80000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Dermatologist treating acne, eczema, and hair loss for adults and children.",
    qualifications: [
      { degree: "MBBS", institution: "Sir Salimullah Medical College", year: 2013 },
      { degree: "DD (Dermatology)", institution: "BSMMU", year: 2019 }
    ],
    independentPractice: null
  },
  {
    index: 3,
    name: "Dr. Tariqul Hasan",
    email: "seed.doctor.03@forcarebook.test",
    phone: "+8801700000003",
    specialties: ["Pediatrics"],
    clinic: "Square Hospital",
    bookingMode: "instant",
    consultationFeeMinor: 60000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Pediatrician covering newborn care, vaccination, and childhood illnesses.",
    qualifications: [
      { degree: "MBBS", institution: "Chittagong Medical College", year: 2014 },
      { degree: "DCH", institution: "Dhaka Shishu Hospital", year: 2020 }
    ],
    independentPractice: null
  },
  {
    index: 4,
    name: "Dr. Sadia Afrin",
    email: "seed.doctor.04@forcarebook.test",
    phone: "+8801700000004",
    specialties: ["Orthopedics"],
    clinic: null,
    bookingMode: "approval",
    consultationFeeMinor: 150000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Orthopedic surgeon focused on sports injuries and joint pain.",
    qualifications: [
      { degree: "MBBS", institution: "Dhaka Medical College", year: 2011 },
      { degree: "MS (Orthopedics)", institution: "NITOR", year: 2017 }
    ],
    independentPractice: {
      name: "Sadia Afrin Chamber",
      address: {
        line1: "House 22, Road 7",
        area: "Dhanmondi",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1209"
      },
      contactPhone: "+8801700000004"
    }
  },
  {
    index: 5,
    name: "Dr. Rahim Uddin",
    email: "seed.doctor.05@forcarebook.test",
    phone: "+8801700000005",
    specialties: ["Neurology"],
    clinic: "Greenview Medical Center",
    bookingMode: "instant",
    consultationFeeMinor: 100000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Neurologist managing migraine, epilepsy, and stroke follow-up.",
    qualifications: [
      { degree: "MBBS", institution: "Mymensingh Medical College", year: 2010 },
      { degree: "MD (Neurology)", institution: "BSMMU", year: 2016 }
    ],
    independentPractice: null
  },
  {
    index: 6,
    name: "Dr. Ayesha Siddiqua",
    email: "seed.doctor.06@forcarebook.test",
    phone: "+8801700000006",
    specialties: ["Gynecology"],
    clinic: "Labaid Specialized Hospital",
    bookingMode: "instant",
    consultationFeeMinor: 90000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "Gynecologist supporting pregnancy care, menstrual health, and fertility questions.",
    qualifications: [
      { degree: "MBBS", institution: "Sher-e-Bangla Medical College", year: 2012 },
      { degree: "MS (Obs & Gynae)", institution: "Dhaka Medical College", year: 2018 }
    ],
    independentPractice: null
  },
  {
    index: 7,
    name: "Dr. Kamrul Islam",
    email: "seed.doctor.07@forcarebook.test",
    phone: "+8801700000007",
    specialties: ["General Medicine"],
    clinic: null,
    bookingMode: "instant",
    consultationFeeMinor: 50000,
    verificationStatus: "verified",
    rejectionReason: null,
    profileStatus: "active",
    bio: "General physician for fever, diabetes, and routine checkups.",
    qualifications: [{ degree: "MBBS", institution: "Rajshahi Medical College", year: 2015 }],
    independentPractice: {
      name: "Kamrul Islam Chamber",
      address: {
        line1: "House 8, Road 12",
        area: "Uttara",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1230"
      },
      contactPhone: "+8801700000007"
    }
  },
  {
    index: 8,
    name: "Dr. Sharmin Akter",
    email: "seed.doctor.08@forcarebook.test",
    phone: "+8801700000008",
    specialties: ["ENT"],
    clinic: "Square Hospital",
    bookingMode: "approval",
    consultationFeeMinor: 70000,
    verificationStatus: "pending",
    rejectionReason: null,
    profileStatus: "pending",
    bio: "ENT specialist for sinus problems, hearing checks, and throat infections.",
    qualifications: [
      { degree: "MBBS", institution: "Dhaka Medical College", year: 2016 },
      { degree: "MS (ENT)", institution: "BSMMU", year: 2021 }
    ],
    independentPractice: null
  },
  {
    index: 9,
    name: "Dr. Mahbub Alam",
    email: "seed.doctor.09@forcarebook.test",
    phone: "+8801700000009",
    specialties: ["Dermatology", "General Medicine"],
    clinic: null,
    bookingMode: "instant",
    consultationFeeMinor: 110000,
    verificationStatus: "pending",
    rejectionReason: null,
    profileStatus: "pending",
    bio: "Dermatologist and general physician with an interest in chronic skin conditions.",
    qualifications: [
      { degree: "MBBS", institution: "Sylhet MAG Osmani Medical College", year: 2014 },
      { degree: "MD (Dermatology)", institution: "BSMMU", year: 2020 }
    ],
    independentPractice: {
      name: "Mahbub Alam Chamber",
      address: {
        line1: "House 5, Road 2",
        area: "Mirpur",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1216"
      },
      contactPhone: "+8801700000009"
    }
  },
  {
    index: 10,
    name: "Dr. Nasrin Sultana",
    email: "seed.doctor.10@forcarebook.test",
    phone: "+8801700000010",
    specialties: ["Pediatrics"],
    clinic: null,
    bookingMode: "approval",
    consultationFeeMinor: 130000,
    verificationStatus: "rejected",
    rejectionReason: "Registration document could not be verified.",
    profileStatus: "suspended",
    bio: "Pediatrician providing child health consultations.",
    qualifications: [{ degree: "MBBS", institution: "Dhaka Medical College", year: 2013 }],
    independentPractice: {
      name: "Nasrin Sultana Chamber",
      address: {
        line1: "House 18, Road 3",
        area: "Gulshan",
        city: "Dhaka",
        district: "Dhaka",
        postalCode: "1212"
      },
      contactPhone: "+8801700000010"
    }
  }
];
