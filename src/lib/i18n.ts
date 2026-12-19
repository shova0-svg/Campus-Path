/**
 * Account Center i18n.
 *
 * The app renders in exactly one language at a time: either every string is
 * English, or every string is Bangla. There is no per-string mixing — a
 * missing key falls back to English rather than leaking the other language.
 */

export type Language = "en" | "bn";

export const LANGUAGES: Language[] = ["en", "bn"];

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  bn: "বাংলা",
};

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "bn";
}

export function normalizeLanguage(value: unknown): Language {
  return isLanguage(value) ? value : "en";
}

/** The Bangla strings used by the Account Center. English is the fallback. */
const en = {
  // Shell / navigation
  account: "Account",
  accountCenter: "Account Center",
  settings: "Settings",
  back: "Back",
  backToAccount: "Back to account",
  profile: "Profile",
  class: "Class",
  notifications: "Notifications",
  appearance: "Appearance",
  language: "Language",
  support: "Support",
  about: "About",
  signOut: "Sign out",
  save: "Save",
  saving: "Saving…",
  saved: "Saved",
  cancel: "Cancel",
  confirm: "Confirm",
  done: "Done",
  edit: "Edit",
  on: "On",
  off: "Off",
  optional: "Optional",
  comingSoon: "Coming soon",

  // Account home
  yourAccount: "Your account",
  accountSubtitle: "Manage your profile, class and preferences.",
  signedInAs: "Signed in as",
  notSignedIn: "Not signed in",
  editProfile: "Edit profile",
  classInfo: "Class info",
  classInfoSubtitle: "Polytechnic, department and shift",
  notificationPrefs: "Notifications",
  notificationPrefsSubtitle: "Reminders, sound and email",
  appearanceSubtitle: "Theme and language",
  languageSubtitle: "Switch the whole app language",
  supportSubtitle: "Send feedback and get help",
  aboutSubtitle: "Version and links",
  yourClass: "Your class",
  classNotSet: "Class info not set yet",
  classNotSetHint: "Add your class to get class reminders.",
  nextClass: "Next class",
  noNextClass: "No upcoming class found",

  // Edit profile
  editProfileTitle: "Edit profile",
  displayName: "Display name",
  displayNameHint: "Shown next to your listings and updates.",
  email: "Email",
  emailHint: "Your sign-in address cannot be changed here.",
  phone: "Phone",
  phoneHint: "Optional. Only used for urgent class updates.",
  avatar: "Profile photo",
  avatarHint: "JPG, PNG or WebP. Up to 2 MB.",
  changePhoto: "Change photo",
  removePhoto: "Remove photo",
  uploadPhoto: "Upload photo",
  photoSaved: "Photo updated",
  photoRemoved: "Photo removed",
  nameRequired: "Enter your name",
  nameTooLong: "Name is too long",
  phoneInvalid: "Enter a valid phone number",
  profileSaved: "Profile saved",

  // Class info
  classInfoTitle: "Class info",
  classInfoIntro:
    "Your routine and reminders are matched from these details. Only your polytechnic is shown.",
  polytechnic: "Polytechnic",
  department: "Department",
  semester: "Semester",
  shift: "Shift",
  firstShift: "1st shift",
  secondShift: "2nd shift",
  classSaved: "Class info saved",
  reminderEnabled: "Class reminders",
  reminderEnabledHint: "Push you a reminder before class starts.",

  // Notifications
  notificationsTitle: "Notifications",
  notificationsIntro: "Choose what Campus Path is allowed to tell you about.",
  pushReminders: "Class reminders",
  pushRemindersHint: "Push notifications before your class starts.",
  notificationSound: "Notification sound",
  notificationSoundHint: "Play a sound when a notification arrives.",
  soundNote: "Background push uses the browser's own sound. This controls in-app sound only.",
  marketingEmails: "Product updates",
  marketingEmailsHint: "Occasional emails about new Campus Path features.",
  pushBlocked: "Push is blocked in your browser settings.",
  pushUnsupported: "This browser does not support push notifications.",
  lastPush: "Last notification",

  // Appearance
  appearanceTitle: "Appearance",
  appearanceIntro: "Choose how Campus Path looks and which language it uses.",
  theme: "Theme",
  themeSystem: "System",
  themeSystemHint: "Follow your device setting",
  themeLight: "Light",
  themeLightHint: "Always bright",
  themeDark: "Dark",
  themeDarkHint: "Always dim",
  appLanguage: "App language",
  languageEnglish: "English",
  languageBangla: "বাংলা",
  languageNote: "The whole app switches to the language you pick.",

  // Support / about
  supportTitle: "Support",
  aboutTitle: "About",
  sendFeedback: "Send feedback",
  sendFeedbackHint: "Tell us what is wrong or what is missing.",
  reportWrongInfo: "Report wrong class info",
  installApp: "Install Campus Path",
  installHint: "Add to your home screen for quick access.",
  version: "Version",
  rateApp: "Rate the app",

  // Student class profile
  classProfile: "Your class profile",
  classProfileIntro:
    "Your class details decide when you get reminders — only your polytechnic is shown.",
  signInFirst: "Sign in first",
  saveProfile: "Save profile",
  updateProfile: "Update profile",

  // Bottom navigation
  navHome: "Home",
  navFeedback: "Feedback",
  navShop: "Shop",
  navCr: "CR",
  navProfile: "Profile",
  navAdmin: "Admin",
  navAi: "AI",
  askAi: "Ask Campus AI",

  // App shell navigation (sidebar groups, rail, top bar)
  navMain: "Main",
  navUpdates: "Updates",
  navYou: "You",
  navTeachers: "Teachers",
  navRightNow: "On campus now",
  navSettings: "Settings",
  navSearch: "Search",
  navSearchPlaceholder: "Search rooms, teachers, notices",
  navInstall: "Install",

  // Global search results
  searchBuildings: "Buildings",
  searchRooms: "Rooms",
  searchFacilities: "Facilities",
  searchTeachers: "Teachers",
  searchNotices: "Notices",
  searchHint: "Type a room, a teacher or a notice.",
  searchNoResults: "Nothing matched that search.",
  searchClear: "Clear",
  searchNavigate: "Navigate",
  searchSelect: "Open",
  searchDismiss: "Close",
  navAccount: "Account menu",
  navCollapseSidebar: "Collapse sidebar",
  navExpandSidebar: "Expand sidebar",
  navSkipToContent: "Skip to content",
  navMainLabel: "Main navigation",
  navOpenMenu: "Open menu",

  // Account centre
  accountCentreTitle: "Account",
  accountCentreSubtitle: "Your profile and preferences",
  preferences: "Preferences",
  dataAndPrivacy: "Data & privacy",
  dataAndPrivacySubtitle: "How your data is used",
  privacyPolicy: "Privacy policy",
  termsOfUse: "Terms of use",
  deleteAccount: "Delete account",
  deleteAccountHint: "Permanently remove your account and data.",
  dangerZone: "Danger zone",
} as const;

export type TranslationKey = keyof typeof en;

const bn: Record<TranslationKey, string> = {
  account: "অ্যাকাউন্ট",
  accountCenter: "অ্যাকাউন্ট সেন্টার",
  settings: "সেটিংস",
  back: "ফিরে যান",
  backToAccount: "অ্যাকাউন্টে ফিরে যান",
  profile: "প্রোফাইল",
  class: "ক্লাস",
  notifications: "নোটিফিকেশন",
  appearance: "অ্যাপের চেহারা",
  language: "ভাষা",
  support: "সহায়তা",
  about: "অ্যাপ সম্পর্কে",
  signOut: "লগ আউট",
  save: "সেভ করুন",
  saving: "সেভ হচ্ছে…",
  saved: "সেভ হয়েছে",
  cancel: "বাতিল",
  confirm: "নিশ্চিত করুন",
  done: "সম্পন্ন",
  edit: "এডিট",
  on: "চালু",
  off: "বন্ধ",
  optional: "ঐচ্ছিক",
  comingSoon: "শীঘ্রই আসছে",

  yourAccount: "আপনার অ্যাকাউন্ট",
  accountSubtitle: "প্রোফাইল, ক্লাস ও পছন্দ সামলান।",
  signedInAs: "সাইন ইন করা আছে",
  notSignedIn: "সাইন ইন করা নেই",
  editProfile: "প্রোফাইল এডিট করুন",
  classInfo: "ক্লাসের তথ্য",
  classInfoSubtitle: "পলিটেকনিক, বিভাগ ও শিফট",
  notificationPrefs: "নোটিফিকেশন",
  notificationPrefsSubtitle: "রিমাইন্ডার, শব্দ ও ইমেইল",
  appearanceSubtitle: "থিম ও ভাষা",
  languageSubtitle: "অ্যাপের পুরো ভাষা বদলান",
  supportSubtitle: "মতামত দিন ও সাহায্য নিন",
  aboutSubtitle: "ভার্সন ও লিঙ্ক",
  yourClass: "আপনার ক্লাস",
  classNotSet: "ক্লাসের তথ্য এখনো দেওয়া হয়নি",
  classNotSetHint: "ক্লাস রিমাইন্ডার পেতে ক্লাসের তথ্য দিন।",
  nextClass: "পরবর্তী ক্লাস",
  noNextClass: "আসন্ন কোনো ক্লাস পাওয়া যায়নি",

  editProfileTitle: "প্রোফাইল এডিট করুন",
  displayName: "নাম",
  displayNameHint: "আপনার পোস্ট ও আপডেটের পাশে দেখা যাবে।",
  email: "ইমেইল",
  emailHint: "সাইন ইন ঠিকানা এখান থেকে বদলানো যায় না।",
  phone: "ফোন",
  phoneHint: "ঐচ্ছিক। শুধু জরুরি ক্লাস আপডেটের জন্য।",
  avatar: "প্রোফাইল ছবি",
  avatarHint: "JPG, PNG বা WebP। সর্বোচ্চ ২ এমবি।",
  changePhoto: "ছবি বদলান",
  removePhoto: "ছবি মুছুন",
  uploadPhoto: "ছবি আপলোড করুন",
  photoSaved: "ছবি আপডেট হয়েছে",
  photoRemoved: "ছবি মুছে ফেলা হয়েছে",
  nameRequired: "আপনার নাম লিখুন",
  nameTooLong: "নাম অনেক বড় হয়ে গেছে",
  phoneInvalid: "সঠিক ফোন নম্বর লিখুন",
  profileSaved: "প্রোফাইল সেভ হয়েছে",

  classInfoTitle: "ক্লাসের তথ্য",
  classInfoIntro: "এই তথ্য থেকেই তোমার রুটিন ও রিমাইন্ডার মেলানো হয়। শুধু তোমার পলিটেকনিক দেখানো হবে।",
  polytechnic: "পলিটেকনিক",
  department: "বিভাগ",
  semester: "সেমিস্টার",
  shift: "শিফট",
  firstShift: "১ম শিফট",
  secondShift: "২য় শিফট",
  classSaved: "ক্লাসের তথ্য সেভ হয়েছে",
  reminderEnabled: "ক্লাস রিমাইন্ডার",
  reminderEnabledHint: "ক্লাস শুরুর আগে পুশ নোটিফিকেশন পাবে।",

  notificationsTitle: "নোটিফিকেশন",
  notificationsIntro: "কী জানাবে তা নির্বাচন করো।",
  pushReminders: "ক্লাস রিমাইন্ডার",
  pushRemindersHint: "ক্লাস শুরুর আগে পুশ নোটিফিকেশন।",
  notificationSound: "নোটিফিকেশনের শব্দ",
  notificationSoundHint: "নোটিফিকেশন এলে শব্দ বাজবে।",
  soundNote:
    "ব্যাকগ্রাউন্ড পুশে ব্রাউজারের নিজস্ব শব্দ ব্যবহার হয়। এখানে শুধু অ্যাপ খোলা অবস্থার শব্দ নিয়ন্ত্রিত হয়।",
  marketingEmails: "নতুন ফিচারের খবর",
  marketingEmailsHint: "Campus Path-এর নতুন ফিচার নিয়ে মাঝে মাঝে ইমেইল।",
  pushBlocked: "ব্রাউজার সেটিংসে পুশ বন্ধ আছে।",
  pushUnsupported: "এই ব্রাউজারে পুশ নোটিফিকেশন কাজ করে না।",
  lastPush: "শেষ নোটিফিকেশন",

  appearanceTitle: "অ্যাপের চেহারা",
  appearanceIntro: "Campus Path কেমন দেখাবে আর কোন ভাষায় চলবে তা বেছে নাও।",
  theme: "থিম",
  themeSystem: "সিস্টেম",
  themeSystemHint: "তোমার ডিভাইসের সেটিংস অনুসরণ করবে",
  themeLight: "লাইট",
  themeLightHint: "সবসময় উজ্জ্বল",
  themeDark: "ডার্ক",
  themeDarkHint: "সবসময় অন্ধকার",
  appLanguage: "অ্যাপের ভাষা",
  languageEnglish: "English",
  languageBangla: "বাংলা",
  languageNote: "যে ভাষা বাছবে, পুরো অ্যাপ সেই ভাষায় চলবে।",

  supportTitle: "সহায়তা",
  aboutTitle: "অ্যাপ সম্পর্কে",
  sendFeedback: "মতামত দিন",
  sendFeedbackHint: "কী ভুল বা কী নেই সেটা জানান।",
  reportWrongInfo: "ভুল ক্লাস তথ্য রিপোর্ট করুন",
  installApp: "Campus Path ইনস্টল করুন",
  installHint: "দ্রুত ব্যবহারের জন্য হোম স্ক্রিনে যোগ করুন।",
  version: "ভার্সন",
  rateApp: "অ্যাপকে রেটিং দিন",

  classProfile: "তোমার ক্লাস প্রোফাইল",
  classProfileIntro: "তোমার ক্লাসের তথ্য দিয়েই রিমাইন্ডার ঠিক হয় — শুধু তোমার পলিটেকনিক দেখানো হবে।",
  signInFirst: "প্রথমে সাইন ইন করো",
  saveProfile: "প্রোফাইল সেভ করুন",
  updateProfile: "প্রোফাইল আপডেট করুন",

  navHome: "হোম",
  navFeedback: "মতামত",
  navShop: "শপ",
  navCr: "সিআর",
  navProfile: "প্রোফাইল",
  navAdmin: "অ্যাডমিন",
  navAi: "এআই",
  askAi: "ক্যাম্পাস এআই জিজ্ঞাসা করুন",

  navMain: "প্রধান",
  navUpdates: "আপডেট",
  navYou: "আপনি",
  navTeachers: "শিক্ষক",
  navRightNow: "এখন ক্যাম্পাসে",
  navSettings: "সেটিংস",
  navSearch: "খুঁজুন",
  navSearchPlaceholder: "রুম, শিক্ষক, নোটিশ খুঁজুন",
  navInstall: "ইনস্টল",

  searchBuildings: "ভবন",
  searchRooms: "রুম",
  searchFacilities: "সুবিধা",
  searchTeachers: "শিক্ষক",
  searchNotices: "নোটিশ",
  searchHint: "রুম, শিক্ষক বা নোটিশের নাম লিখুন।",
  searchNoResults: "এই খোঁজে কিছু পাওয়া যায়নি।",
  searchClear: "মুছুন",
  searchNavigate: "চলাচল",
  searchSelect: "খুলুন",
  searchDismiss: "বন্ধ করুন",
  navAccount: "অ্যাকাউন্ট মেনু",
  navCollapseSidebar: "সাইডবার সংকুচিত করুন",
  navExpandSidebar: "সাইডবার বিস্তার করুন",
  navSkipToContent: "মূল অংশে যান",
  navMainLabel: "প্রধান নেভিগেশন",
  navOpenMenu: "মেনু খুলুন",

  accountCentreTitle: "অ্যাকাউন্ট",
  accountCentreSubtitle: "তোমার প্রোফাইল ও পছন্দ",
  preferences: "পছন্দসমূহ",
  dataAndPrivacy: "ডেটা ও গোপনীয়তা",
  dataAndPrivacySubtitle: "তোমার ডেটা কীভাবে ব্যবহার হয়",
  privacyPolicy: "গোপনীয়তা নীতি",
  termsOfUse: "ব্যবহারের শর্ত",
  deleteAccount: "অ্যাকাউন্ট মুছুন",
  deleteAccountHint: "তোমার অ্যাকাউন্ট ও ডেটা স্থায়ীভাবে মুছে যাবে।",
  dangerZone: "বিপজ্জনক এলাকা",
};

export const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, bn };

/**
 * Translate a key for `language`. Unknown languages and missing keys fall
 * back to English so the UI never shows a raw key or the other language.
 */
export function translate(language: Language, key: TranslationKey): string {
  const dict = DICTIONARIES[language] ?? DICTIONARIES.en;
  return dict[key] ?? DICTIONARIES.en[key] ?? key;
}

/** Pick the string for the active language from a pair. */
export function pick<T>(language: Language, values: Record<Language, T>): T {
  return values[language] ?? values.en;
}
