import { createFileRoute } from "@tanstack/react-router";
import { PageFrame } from "@/components/shell/PageFrame";
import { LiveClasses } from "@/components/sohoj/LiveClasses";

export const Route = createFileRoute("/right-now")({
  head: () => ({
    meta: [
      { title: "Right now on campus — Campus Path" },
      {
        name: "description",
        content: "Live class schedule: what is happening on campus right now.",
      },
    ],
  }),
  component: RightNowPage,
});

function RightNowPage() {
  return (
    <PageFrame>
      <main className="w-full">
        <LiveClasses />
      </main>
    </PageFrame>
  );
}
