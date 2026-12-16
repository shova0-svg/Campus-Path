import type { ClassRoutine } from "@/lib/routine";
import { db } from "./client";

type Row = {
  id: string;
  institute_id: string;
  department: string;
  semester: number;
  group: string;
  shift: string;
  data: Record<string, unknown> | null;
};

export async function listRoutines(): Promise<ClassRoutine[]> {
  const { data, error } = await db.from("routines").select("*");
  if (error) throw error;
  return (data ?? []).map((r) => {
    const row = r as Row;
    return {
      ...(row.data as unknown as ClassRoutine),
      id: row.id,
      instituteId: row.institute_id,
      department: row.department,
      semester: row.semester,
      shift: row.shift,
    } as ClassRoutine;
  });
}
