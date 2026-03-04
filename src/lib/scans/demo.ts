export type DemoContent = {
  headline: string;
  subheadline: string;
  services: string[];
  ctaLabel: string;
  areaServed: string;
};

type BusinessInput = {
  name: string;
  types: string[];
  address: string;
};

export function buildDemoLanding(business: BusinessInput): {
  templateKey: string;
  content: DemoContent;
} {
  const name = business.name;
  const typesStr = business.types.join(" ").toLowerCase();

  const templateKey = selectTemplateKey(typesStr);
  const content = {
    headline: `${name} in Montreal`,
    subheadline: "Fast, professional service with clear next steps.",
    services: pickServices(typesStr),
    ctaLabel: "Request a quote",
    areaServed: "Serving Montreal and nearby neighborhoods",
  };

  return { templateKey, content };
}

function selectTemplateKey(types: string): string {
  if (types.includes("physio") || types.includes("doctor") || types.includes("health")) {
    return "health";
  }
  if (types.includes("salon") || types.includes("beauty") || types.includes("spa")) {
    return "beauty";
  }
  if (types.includes("plumb") || types.includes("hvac") || types.includes("electrician")) {
    return "home-services";
  }
  if (types.includes("restaurant") || types.includes("cafe") || types.includes("bar")) {
    return "restaurant";
  }
  if (types.includes("lawyer") || types.includes("accounting") || types.includes("office")) {
    return "professional";
  }
  return "contractor";
}

function pickServices(types: string): string[] {
  if (types.includes("physio") || types.includes("health")) {
    return ["Injury rehab", "Mobility therapy", "Sports recovery"];
  }
  if (types.includes("plumb")) {
    return ["Emergency repairs", "Leak detection", "Water heater installs"];
  }
  if (types.includes("salon") || types.includes("beauty")) {
    return ["Precision cuts", "Color services", "Styling packages"];
  }
  if (types.includes("restaurant") || types.includes("cafe")) {
    return ["Fresh daily menu", "Online ordering", "Group reservations"];
  }
  return ["Custom estimates", "Trusted local team", "Fast response"];
}
