import { createFileRoute } from "@tanstack/react-router";
import { PageFrame } from "@/components/shell/PageFrame";
import { TeacherDirectory } from "@/components/sohoj/TeacherDirectory";
import { INSTITUTES } from "@/lib/campus-data";

export const Route = createFileRoute("/teachers")({
  // The global search opens this screen already filtered to a teacher.
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q.trim() !== "" ? { q } : {};
  },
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
  const { q } = Route.useSearch();
  return (
    <PageFrame>
      <div className="w-full">
        <TeacherDirectory instituteName={INSTITUTES[0].name} {...(q ? { initialQuery: q } : {})} />
      </div>
    </PageFrame>
  );
}
