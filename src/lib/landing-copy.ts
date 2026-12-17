/**
 * Landing page copy (DESIGN.md §12).
 *
 * The copy is approved verbatim in the design document — this module only
 * moves it into code, in English and Bangla. Nothing here may be reworded:
 * the availability statement in particular must stay honest, because the app
 * has real campus data for exactly one institute.
 */

export type LandingLanguage = "en" | "bn";

export interface LandingFeature {
  /** Stable key, also used as the React key and the anchor id. */
  id: string;
  title: string;
  body: string;
}

export interface LandingFaq {
  id: string;
  question: string;
  answer: string;
}

export interface LandingStep {
  id: string;
  title: string;
  body: string;
}

export interface LandingCopy {
  nav: {
    features: string;
    howItWorks: string;
    forCrs: string;
    faq: string;
    install: string;
    googleCta: string;
    skipToContent: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    headlineBangla: string;
    support: string;
    primaryCta: string;
    secondaryCta: string;
    trust: string[];
  };
  problems: { title: string; items: string[] };
  features: { title: string; subtitle: string; items: LandingFeature[] };
  howItWorks: { title: string; subtitle: string; steps: LandingStep[] };
  forCrs: { title: string; subtitle: string; items: string[] };
  availability: { title: string; body: string };
  faq: { title: string; subtitle: string; items: LandingFaq[] };
  finalCta: { title: string; body: string; button: string };
  footer: {
    productHeading: string;
    productLinks: { label: string; href: string }[];
    legalHeading: string;
    legalLinks: { label: string; href: string }[];
    tagline: string;
    copyright: string;
  };
}

const EN: LandingCopy = {
  nav: {
    features: "Features",
    howItWorks: "How it works",
    forCrs: "For CRs and admins",
    faq: "FAQ",
    install: "Install",
    googleCta: "Continue with Google",
    skipToContent: "Skip to content",
  },
  hero: {
    eyebrow: "For polytechnic students in Bangladesh",
    headline: "Find your way on campus.",
    headlineBangla: "ক্যাম্পাসে নিজের পথ খুঁজে নিন",
    support:
      "Your class routine, the next room you need, and the time to leave — in one place, in Bangla and English.",
    primaryCta: "Continue with Google",
    secondaryCta: "See the app",
    trust: [
      "Works offline after one online visit",
      "Installs like an app",
      "Bangla + English",
      "Free for students",
    ],
  },
  problems: {
    title: "The everyday problems",
    items: [
      "The room number is on a notice board — but not in your pocket.",
      "You find out your next class changed when you're already late.",
      "Getting to the academic building takes longer than you think.",
    ],
  },
  features: {
    title: "Everything your day on campus needs",
    subtitle: "Eight tools that work together, so you are never the student who finds out late.",
    items: [
      {
        id: "routine",
        title: "Class routine with Now / Next",
        body: "See what class is running right now and what comes next — with the room for each one.",
      },
      {
        id: "journey",
        title: "Next Class Journey",
        body: "Walking time between buildings and the exact minute to leave, so you arrive on time.",
      },
      {
        id: "map",
        title: "Campus map & building QR",
        body: "Search a room number or scan the QR checkpoint at a building entrance for step-by-step directions.",
      },
      {
        id: "teachers",
        title: "Teacher directory",
        body: "Find a teacher by name or department, with office room and contact details.",
      },
      {
        id: "cr",
        title: "CR class updates",
        body: "Your class representative can post schedule changes and notices. You see them in the app.",
      },
      {
        id: "shop",
        title: "Campus Shop",
        body: "Buy and sell second-hand books and campus gear from students on your campus.",
      },
      {
        id: "offline",
        title: "Works offline & installs like an app",
        body: "Open it once with internet and it downloads what your class needs. After that your routine, the campus map, teachers, notices and class updates all work with the network off. Add it to your home screen to open it like an app.",
      },
      {
        id: "ai",
        title: "Campus AI",
        body: "Ask a question about your campus in Bangla or English and get an answer with sources from the app.",
      },
    ],
  },
  howItWorks: {
    title: "How it works",
    subtitle: "Three steps, then you are set for the semester.",
    steps: [
      {
        id: "signin",
        title: "Sign in with Google",
        body: "One tap, no password to remember.",
      },
      {
        id: "class",
        title: "Set your class",
        body: "Pick your institute, department, semester and group. Your week fills in automatically.",
      },
      {
        id: "day",
        title: "Get your day",
        body: "Open the app and see what's on, where it is, and when to leave.",
      },
    ],
  },
  forCrs: {
    title: "For CRs and admins",
    subtitle: "Run your class and your campus from the same app.",
    items: [
      "Class representatives can post routine changes, room swaps and notices — everyone in the class sees them in the app.",
      "Admins manage rooms, teachers, notices and the Campus Shop from one panel, with per-institute access.",
      "Report wrong information from any room or teacher — the report goes to the campus admin.",
    ],
  },
  availability: {
    title: "Where it is live today",
    body: "Live today at Rajshahi Govt. Polytechnic Institute. More institutes are being added as their campus data is prepared.",
  },
  faq: {
    title: "Questions, answered",
    subtitle: "What students ask before they install.",
    items: [
      {
        id: "offline",
        question: "Does it work without internet?",
        answer:
          "Yes, once you have opened it with internet. It then downloads your routine, the campus map, teachers, notices and class updates, and keeps them on your phone. With the network off you can read all of that, find routes and scan QR codes. Signing in, Campus AI, the Google Map tab, and anything that writes — posting, buying, editing — need a connection.",
      },
      {
        id: "install",
        question: "How do I install it?",
        answer:
          "Open the site on your phone and use your browser's 'Add to Home Screen' option, or install it from the Install button in the app. It then opens full-screen like a normal app.",
      },
      {
        id: "privacy",
        question: "Who can see my data?",
        answer:
          "Your name and class details are visible to your campus admins so they can manage the app for your institute. Your phone number is only visible to you. We do not sell personal data.",
      },
      {
        id: "cr-visibility",
        question: "Who can see CR updates?",
        answer:
          "Class updates are visible to students in that class. Other students in your institute can see that a notice exists, but class-specific updates stay within the class.",
      },
    ],
  },
  finalCta: {
    title: "Get to class on time",
    body: "One tap to sign in. Your week fills in the moment you pick your class.",
    button: "Continue with Google",
  },
  footer: {
    productHeading: "Product",
    productLinks: [
      { label: "Features", href: "#features" },
      { label: "How it works", href: "#how-it-works" },
      { label: "For CRs and admins", href: "#for-crs" },
      { label: "FAQ", href: "#faq" },
    ],
    legalHeading: "Legal",
    legalLinks: [
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of use", href: "/terms" },
    ],
    tagline: "Made for Bangladesh polytechnic students",
    copyright: "© 2026 Campus Path",
  },
};

const BN: LandingCopy = {
  nav: {
    features: "ফিচার",
    howItWorks: "কীভাবে কাজ করে",
    forCrs: "সিআর ও অ্যাডমিনদের জন্য",
    faq: "সাধারণ প্রশ্ন",
    install: "ইনস্টল",
    googleCta: "Google দিয়ে শুরু করুন",
    skipToContent: "মূল অংশে যান",
  },
  hero: {
    eyebrow: "বাংলাদেশের পলিটেকনিক শিক্ষার্থীদের জন্য",
    headline: "ক্যাম্পাসে নিজের পথ খুঁজে নিন",
    headlineBangla: "ক্যাম্পাসে নিজের পথ খুঁজে নিন",
    support: "ক্লাস রুটিন, পরের রুম, আর কখন বের হবেন — সব এক জায়গায়, বাংলা ও ইংরেজিতে।",
    primaryCta: "Google দিয়ে শুরু করুন",
    secondaryCta: "অ্যাপটি দেখুন",
    trust: [
      "একবার অনলাইনে খুললে অফলাইনে কাজ করে",
      "অ্যাপের মতো ইনস্টল হয়",
      "বাংলা + ইংরেজি",
      "শিক্ষার্থীদের জন্য ফ্রি",
    ],
  },
  problems: {
    title: "প্রতিদিনের সমস্যা",
    items: [
      "রুম নম্বর নোটিশ বোর্ডে আছে — কিন্তু আপনার পকেটে নেই।",
      "পরের ক্লাস বদলে গেছে জানতে পারেন তখনই, যখন আপনি দেরি করে ফেলেছেন।",
      "একাডেমিক ভবনে যেতে সময় বেশি লাগে, যতটা আপনি ভাবেন।",
    ],
  },
  features: {
    title: "ক্যাম্পাসে দিন চালানোর সবকিছু",
    subtitle: "আটটি টুল একসাথে কাজ করে, তাই আপনি আর দেরিতে জানবেন না।",
    items: [
      {
        id: "routine",
        title: "এখন/পরের ক্লাস",
        body: "কোন ক্লাস চলছে আর পরে কোনটা — দুটোই দেখুন, সাথে রুম নম্বর।",
      },
      {
        id: "journey",
        title: "পরবর্তী ক্লাসের যাত্রা",
        body: "ভবন থেকে ভবনে হাঁটার সময় আর ঠিক কতটায় বের হতে হবে।",
      },
      {
        id: "map",
        title: "ক্যাম্পাস ম্যাপ ও বিল্ডিং QR",
        body: "রুম নম্বর খুঁজুন বা ভবনের প্রবেশমুখের QR স্ক্যান করে ধাপে ধাপে পথ নিন।",
      },
      {
        id: "teachers",
        title: "শিক্ষক তালিকা",
        body: "নাম বা বিভাগ দিয়ে শিক্ষক খুঁজুন — অফিস রুম ও যোগাযোগের তথ্য সহ।",
      },
      {
        id: "cr",
        title: "সিআর ক্লাস আপডেট",
        body: "আপনার ক্লাস রেপ সময়-সূচির পরিবর্তন আর নোটিশ দিতে পারেন। সবাই অ্যাপেই দেখতে পাবেন।",
      },
      {
        id: "shop",
        title: "ক্যাম্পাস শপ",
        body: "শিক্ষার্থীদের কাছ থেকে পুরনো বই ও ক্যাম্পাসের জিনিস কিনুন-বিক্রি করুন।",
      },
      {
        id: "offline",
        title: "অফলাইন ও ইনস্টল",
        body: "একবার ইন্টারনেট চালু করে খুললে অ্যাপ আপনার ক্লাসের সব তথ্য ডাউনলোড করে নেয়। এরপর নেটওয়ার্ক ছাড়াই রুটিন, ক্যাম্পাস ম্যাপ, শিক্ষক, নোটিশ ও ক্লাস আপডেট কাজ করে। হোম স্ক্রিনে যোগ করলে অ্যাপের মতো খুলবে।",
      },
      {
        id: "ai",
        title: "ক্যাম্পাস এআই",
        body: "বাংলা বা ইংরেজিতে ক্যাম্পাস সম্পর্কে প্রশ্ন করুন, উত্তর পাবেন অ্যাপের তথ্য থেকে।",
      },
    ],
  },
  howItWorks: {
    title: "কীভাবে কাজ করে",
    subtitle: "তিন ধাপ, তারপর সেমিস্টার ভরতা আপনার।",
    steps: [
      {
        id: "signin",
        title: "Google দিয়ে সাইন ইন করুন",
        body: "এক ট্যাপ, পাসওয়ার্ড মনে রাখার দরকার নেই।",
      },
      {
        id: "class",
        title: "আপনার ক্লাস সেট করুন",
        body: "ইনস্টিটিউট, বিভাগ, সেমিস্টার আর গ্রুপ বাছুন। আপনার সপ্তাহ নিজে থেকেই সাজে।",
      },
      {
        id: "day",
        title: "দিনটা শুরু করুন",
        body: "অ্যাপ খুলুন — কী আছে, কোথায়, আর কখন বের হবেন।",
      },
    ],
  },
  forCrs: {
    title: "সিআর ও অ্যাডমিনদের জন্য",
    subtitle: "একই অ্যাপ থেকে আপনার ক্লাস আর ক্যাম্পাস সামলান।",
    items: [
      "ক্লাস রেপরা রুটিন পরিবর্তন, রুম স্থানান্তর আর নোটিশ দিতে পারেন — ক্লাসের সবাই অ্যাপেই দেখেন।",
      "অ্যাডমিনরা এক প্যানেল থেকে রুম, শিক্ষক, নোটিশ আর ক্যাম্পাস শপ সামলান, ইনস্টিটিউট অনুযায়ী প্রবেশাধিকার থাকে।",
      "রুম বা শিক্ষকের তথ্য ভুল মনে হলে যেকোনো জায়গা থেকে রিপোর্ট করুন — রিপোর্ট ক্যাম্পাস অ্যাডমিন পাবেন।",
    ],
  },
  availability: {
    title: "আজকাল কোথায় চালু আছে",
    body: "আজকাল রাজশাহী সরকারি পলিটেকনিক ইনস্টিটিউটে চালু আছে। ক্যাম্পাসের তথ্য প্রস্তুত হওয়ার সাথে সাথে আরও ইনস্টিটিউট যুক্ত হচ্ছে।",
  },
  faq: {
    title: "প্রশ্নের উত্তর",
    subtitle: "ইনস্টল করার আগে যা শিক্ষার্থীরা জানতে চান।",
    items: [
      {
        id: "offline",
        question: "ইন্টারনেট ছাড়া কি কাজ করে?",
        answer:
          "হ্যাঁ — একবার ইন্টারনেট চালু করে খুললে। এরপর অ্যাপ আপনার রুটিন, ক্যাম্পাস ম্যাপ, শিক্ষক, নোটিশ ও ক্লাস আপডেট ফোনে সংরক্ষণ করে রাখে। ইন্টারনেট ছাড়া এসব দেখা, রাস্তা খোঁজা ও QR স্ক্যান করা যায়। সাইন ইন, ক্যাম্পাস এআই, Google Map ট্যাব এবং যেকোনো পোস্ট, কেনা বা এডিট করার কাজে ইন্টারনেট লাগে।",
      },
      {
        id: "install",
        question: "কীভাবে ইনস্টল করব?",
        answer:
          "ফোনে সাইট খুলে ব্রাউজারের 'হোম স্ক্রিনে যোগ করুন' অপশন ব্যবহার করুন, অথবা অ্যাপের Install বোতাম থেকে। এরপর এটি অ্যাপের মতো পুরো স্ক্রিনে খুলবে।",
      },
      {
        id: "privacy",
        question: "আমার তথ্য কারা দেখতে পাবে?",
        answer:
          "আপনার নাম ও ক্লাসের তথ্য আপনার ইনস্টিটিউটের অ্যাডমিনরা দেখতে পান, যাতে তারা অ্যাপ সামলাতে পারেন। আপনার ফোন নম্বর শুধু আপনিই দেখতে পাবেন। আমরা ব্যক্তিগত তথ্য বিক্রি করি না।",
      },
      {
        id: "cr-visibility",
        question: "সিআর আপডেট কারা দেখতে পাবে?",
        answer:
          "ক্লাস আপডেট ওই ক্লাসের শিক্ষার্থীরা দেখতে পান। আপনার ইনস্টিটিউটের অন্য শিক্ষার্থীরা দেখতে পায় একটি নোটিশ আছে, কিন্তু ক্লাস-নির্দিষ্ট আপডেট ক্লাসের ভিতরেই থাকে।",
      },
    ],
  },
  finalCta: {
    title: "সময়মতো ক্লাসে পৌঁছান",
    body: "সাইন ইনে এক ট্যাপ। ক্লাস বাছার সাথে সাথেই সপ্তাহ সাজে।",
    button: "Google দিয়ে শুরু করুন",
  },
  footer: {
    productHeading: "প্রোডাক্ট",
    productLinks: [
      { label: "ফিচার", href: "#features" },
      { label: "কীভাবে কাজ করে", href: "#how-it-works" },
      { label: "সিআর ও অ্যাডমিনদের জন্য", href: "#for-crs" },
      { label: "সাধারণ প্রশ্ন", href: "#faq" },
    ],
    legalHeading: "আইনি",
    legalLinks: [
      { label: "গোপনীয়তা নীতি", href: "/privacy" },
      { label: "ব্যবহারের শর্ত", href: "/terms" },
    ],
    tagline: "বাংলাদেশের পলিটেকনিক শিক্ষার্থীদের জন্য",
    copyright: "© ২০২৬ ক্যাম্পাস পাথ",
  },
};

export const LANDING_COPY: Record<LandingLanguage, LandingCopy> = { en: EN, bn: BN };

export function landingCopy(language: LandingLanguage): LandingCopy {
  return LANDING_COPY[language] ?? EN;
}
