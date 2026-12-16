import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/brand/LegalPage";
import { legalHead } from "@/components/brand/legal-head";

export const Route = createFileRoute("/terms")({
  head: () =>
    legalHead(
      "Terms of use",
      "The rules for using Campus Path as a polytechnic student.",
      "/terms",
    ),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="16 December 2026"
      intro="By using Campus Path you agree to these terms. They exist to keep the app useful and fair for every student on campus."
      sections={[
        {
          heading: "Who the app is for",
          body: [
            "Campus Path is for students and staff of the polytechnic that operates it. Your account is personal: do not sign in on behalf of somebody else, and do not share your password or let others use your session.",
          ],
        },
        {
          heading: "Your account",
          body: [
            "You are responsible for what happens under your account, including the class updates you post as a class representative and the listings you post in the Campus Shop.",
            "Tell your campus admin straight away if you think somebody else has used your account.",
          ],
        },
        {
          heading: "Content you post",
          body: [
            "Class updates and shop listings must describe something real. Do not post false room numbers, fake prices or notices that were never issued by the class representative.",
            "Do not post content that is illegal, offensive, or that exposes somebody's private information. Your campus admin may remove a post that breaks this rule.",
          ],
        },
        {
          heading: "The Campus Shop",
          body: [
            "The shop is a marketplace between students. Prices, availability and pickup arrangements are agreed between the two people in the chat, not by us. We do not deliver items and we do not guarantee that a sale happens.",
            "Never share your password or a payment PIN with another student. Meet in a public place on campus when you collect or hand over an item.",
          ],
        },
        {
          heading: "Campus map and walking directions",
          body: [
            "Walking times and routes are estimates calculated from the campus map. They do not account for crowds, closures or construction. Always allow a little extra time, and follow the instructions of your campus staff if a path is closed.",
          ],
        },
        {
          heading: "Availability",
          body: [
            "The app and its offline cache are provided as they are. We keep it working and available, but we cannot promise it will never be interrupted. Some features, such as sending a purchase request, need a working connection.",
          ],
        },
        {
          heading: "Ending your use",
          body: [
            "You can stop using Campus Path and delete your account at any time. A campus admin may also suspend an account that breaks these terms, for example by posting false notices or by abusing the shop.",
          ],
        },
        {
          heading: "Changes to these terms",
          body: [
            "If these terms change, the date at the top of this page changes with it. Continuing to use the app after a change means you accept the updated terms.",
          ],
        },
      ]}
    />
  );
}
