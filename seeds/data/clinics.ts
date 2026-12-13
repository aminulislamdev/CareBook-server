// Seed reference data for development only. Phone numbers are fictional.
export type SeedClinic = {
  name: string;
  slug: string;
  address: {
    line1: string;
    area: string;
    city: string;
    district: string;
    postalCode: string;
  };
  contact: {
    phone: string;
    email: string;
  };
};

export const seedClinics: SeedClinic[] = [
  {
    name: "Greenview Medical Center",
    slug: "greenview-medical-center",
    address: {
      line1: "House 12, Road 5",
      area: "Dhanmondi",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: "1205"
    },
    contact: {
      phone: "+8802000000001",
      email: "greenview@forcarebook.test"
    }
  },
  {
    name: "Labaid Specialized Hospital",
    slug: "labaid-specialized-hospital",
    address: {
      line1: "House 1, Road 4",
      area: "Dhanmondi",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: "1209"
    },
    contact: {
      phone: "+8802000000002",
      email: "labaid@forcarebook.test"
    }
  },
  {
    name: "Square Hospital",
    slug: "square-hospital",
    address: {
      line1: "18/F Bir Uttam Qazi Nuruzzaman Sarak",
      area: "West Panthapath",
      city: "Dhaka",
      district: "Dhaka",
      postalCode: "1205"
    },
    contact: {
      phone: "+8802000000003",
      email: "square@forcarebook.test"
    }
  }
];
