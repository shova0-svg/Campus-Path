import { createFileRoute } from "@tanstack/react-router";
import { PageFrame } from "@/components/shell/PageFrame";
import { TeacherDirectory } from "@/components/sohoj/TeacherDirectory";
import { INSTITUTES } from "@/lib/campus-data";

export const Route = createFileRoute("/teachers")({
  head: () => ({
    meta: [
      { title: "Teachers — Campus Path" },
      {
        name: "description",
        content: "Department-wise faculty directory of Rajshahi Govt. Polytechnic Institute.",
      },
    ],
  }),
  component: TeachersPage,
});

function TeachersPage() {
  return (
    <PageFrame>
      <main className="w-full">
        <TeacherDirectory instituteName={INSTITUTES[0].name} />
      </main>
    </PageFrame>
  );
}
