import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/brand/LegalPage";
import { legalHead } from "@/components/brand/legal-head";

export const Route = createFileRoute("/privacy")({
  head: () =>
    legalHead(
      "Privacy policy",
      "What Campus Path collects, who can see it, and what you can delete.",
      "/privacy",
    ),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="16 December 2026"
      intro="Campus Path is a student app for polytechnics in Bangladesh. It keeps as little as it can, and it never sells your data."
      sections={[
        {
          heading: "What we collect",
          body: [
            "Your name, email address and profile photo come from the Google account you sign in with. We use them to show your name on class updates and to recognise your account.",
            "Your institute, department, semester and shift let us show you the right routine, the right teachers and the right class notices. Your phone number is optional and is only visible to you.",
            "We also store the app settings you choose — language, theme, notification preferences — and a cached copy of the pages you have opened, so the app keeps working without a connection.",
          ],
        },
        {
          heading: "Who can see your data",
          body: [
            "Your campus admins can see your name, institute, department and semester. They need this to manage rooms, teachers and notices for your institute, and to know which class a CR manages.",
            "The class representative of your class can post class updates that every student in that class sees. Those posts show the CR's name.",
            "Other students of your institute can see that a notice exists for a class, so they are not left out, but they cannot read the details of a notice that is not for their class.",
            "Your phone number and your shop contact details are only shared with a buyer when you choose to answer a purchase request. Nobody can browse them.",
          ],
        },
        {
          heading: "What we do not do",
          body: [
            "We do not sell, rent or trade your personal data. We do not use your routine for advertising. We do not build profiles of you for anyone else.",
          ],
        },
        {
          heading: "Where the data lives",
          body: [
            "Your account data is stored on Supabase, which hosts the app's database with servers in South Asia. Your cached pages and app settings stay on your own device.",
          ],
        },
        {
          heading: "Deleting your account",
          body: [
            "You can delete your account from the app at any time. When you do, your profile, your class posts and your shop listings are removed, and your cached data is cleared from your device.",
            "If you would rather ask us to delete it, write to the campus admin of your institute, who manages your institute's data on our behalf.",
          ],
        },
        {
          heading: "Changes to this policy",
          body: [
            "If this policy changes, the date at the top of this page changes with it. The version you accepted when you signed up is the version that applies to your account.",
          ],
        },
      ]}
    />
  );
}
