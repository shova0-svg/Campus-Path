/**
 * The signed-in home screen.
 *
 * It lives in its own module so the public landing route does not pull the
 * dashboard's code — or its data fetching — into the public bundle. The
 * route loads this module lazily, only once a visitor is signed in
 * (DESIGN.md §15.1: the landing page ships no data fetching).
 *
 * The layout is deliberately small: a slim header, an alert strip that only
 * appears when it matters, ONE status card and a grid of eight tiles. Every
 * feature that used to sit inline now opens in a sheet or on its own page,
 * so nothing is more than one tap away.
 */
import { safeGet, safeSet } from "@/lib/storage";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { BellRing, Building2, CheckCircle2, LocateFixed, QrCode, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";
const QrScannerDialog = lazy(() =>
  import("@/components/sohoj/QrScannerDialog").then((m) => ({ default: m.QrScannerDialog })),
);
import type { EditTarget } from "@/components/sohoj/LocationFormDialog";
const LocationFormDialog = lazy(() =>
  import("@/components/sohoj/LocationFormDialog").then((m) => ({ default: m.LocationFormDialog })),
);
const AdminPanel = lazy(() =>
  import("@/components/sohoj/AdminPanel").then((m) => ({ default: m.AdminPanel })),
);
const JourneySheetBody = lazy(() =>
  import("@/components/shell/sheets/JourneySheetBody").then((m) => ({
    default: m.JourneySheetBody,
  })),
);
const LiveSheetBody = lazy(() =>
  import("@/components/shell/sheets/LiveSheetBody").then((m) => ({ default: m.LiveSheetBody })),
);
const NoticesSheetBody = lazy(() =>
  import("@/components/shell/sheets/NoticesSheetBody").then((m) => ({
    default: m.NoticesSheetBody,
  })),
);
const PlacesSheetBody = lazy(() =>
  import("@/components/shell/sheets/PlacesSheetBody").then((m) => ({
    default: m.PlacesSheetBody,
  })),
);
const BuildingSheetBody = lazy(() =>
  import("@/components/shell/sheets/BuildingSheetBody").then((m) => ({
    default: m.BuildingSheetBody,
  })),
);
const MapSheetBody = lazy(() =>
  import("@/components/shell/sheets/MapSheetBody").then((m) => ({
    default: m.MapSheetBody,
  })),
);
const RoutineSheetBody = lazy(() =>
  import("@/components/shell/sheets/RoutineSheetBody").then((m) => ({
    default: m.RoutineSheetBody,
  })),
);
import {
  addInstituteAdmin,
  deleteBuilding,
  deleteLocation,
  removeInstituteAdmin,
  upsertBuilding,
  upsertLocation,
  type AdminAccount,
  type BuildingStore,
  type LocationStore,
} from "@/lib/admin";
import { useAdminRole } from "@/hooks/use-admin-role";
import { useNotices } from "@/hooks/use-notices";
import { useClassUpdates } from "@/hooks/use-class-updates";
import { useNow } from "@/hooks/use-now";
import { useConnectivity } from "@/hooks/use-connectivity";
import { getSyncStatus, subscribeSyncStatus, syncNow } from "@/lib/offline-sync";
import { subscribeOutbox } from "@/lib/outbox";
import { summarizeForBanner } from "@/lib/class-updates";
import {
  adminsResource,
  buildingsResource,
  roomsResource,
  routinesResource,
  startSync,
  teachersResource,
} from "@/lib/resources";
import { removeBuildingRow, upsertBuildingRow } from "@/lib/repo/buildings";
import { removeRoomRow, upsertRoomRow } from "@/lib/repo/rooms";
import { removeTeacherRow, upsertTeacherRow } from "@/lib/repo/teachers";
import { addAdminByEmail, removeAdminRow } from "@/lib/repo/admins";
import type { Building } from "@/lib/campus-data";
import {
  classesInRoom,
  currentClasses,
  currentClassesInRoom,
  mergeRoutineRooms,
  type ClassRoutine,
} from "@/lib/routine";
import {
  ALL_START_POINTS,
  groupInstitutes,
  INSTITUTES,
  MAIN_GATE,
  QR_START_POINT,
  START_POINTS,
  type CampusLocation,
  type InstituteGroup,
  type StartPointId,
} from "@/lib/campus-data";
import { decodeQr, type QrTarget } from "@/lib/qr";
import {
  matchRoutine,
  nextClassJourney,
  parseStudent,
  STUDENT_KEY,
  type StudentProfile,
} from "@/lib/student";
import { loadStudentProfile } from "@/lib/repo/student";
import { DetailSheet } from "@/components/shell/DetailSheet";
import { HomeAlertStrip } from "@/components/shell/HomeAlertStrip";
import { HomeStatusCard } from "@/components/shell/HomeStatusCard";
import { todayClassCount } from "@/lib/home-today";
import { HomeTiles } from "@/components/shell/HomeTiles";
import { isBuildingId, isPanelId, isRoomCode, isStartId, type PanelId } from "@/lib/home-panels";
import { isRoutineDay, type Day } from "@/lib/routine-day";
import {
  deleteTeacher,
  teacherForSave,
  upsertTeacher,
  type Teacher,
  type TeacherStore,
} from "@/lib/teachers";
import { logEvent } from "@/lib/analytics";
import { Onboarding, InstallHint } from "@/components/sohoj/Onboarding";
import { OPEN_ADMIN_EVENT } from "@/lib/shell-events";

const INSTITUTE_GROUPS = groupInstitutes(INSTITUTES);

function groupByInstitute<T extends { instituteId?: string }>(list: T[]): Record<string, T[]> {
  return list.reduce<Record<string, T[]>>((acc, item) => {
    const id = item.instituteId ?? "rpi";
    (acc[id] ??= []).push(item);
    return acc;
  }, {});
}

/** The panels Home can open through the `?panel=` search param. */
export function HomeRoute() {
  const [instituteId, setInstituteId] = useState(INSTITUTES[0].id);
  const [allRooms, setAllRooms] = useState<ReturnType<typeof roomsResource.get>>([]);
  const [lastSynced, setLastSynced] = useState(() => new Date(0));
  const [mounted, setMounted] = useState(false);
  const [syncStatus, setSyncStatus] = useState(() => getSyncStatus());
  useEffect(() => subscribeSyncStatus(setSyncStatus), []);
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const adminEmail = user?.email ?? null;
  const [panelOpen, setPanelOpen] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [formInstituteId, setFormInstituteId] = useState<string>(INSTITUTES[0].id);
  const [startId, setStartId] = useState<StartPointId>("main-gate");
  const [startBuildingId, setStartBuildingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [allBuildings, setAllBuildings] = useState<ReturnType<typeof buildingsResource.get>>([]);
  const [allTeachers, setAllTeachers] = useState<ReturnType<typeof teachersResource.get>>([]);
  const [routines, setRoutines] = useState<ClassRoutine[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const adminRole = useAdminRole();

  // The sheet that is open lives in the URL, so the phone Back button closes
  // it and a panel can be shared or reloaded.
  const search = useSearch({ strict: false }) as {
    panel?: string;
    building?: string;
    room?: string;
    start?: string;
    day?: string;
  };
  const panelParam = isPanelId(search.panel) ? search.panel : null;
  const buildingParam = isBuildingId(search.building) ? search.building : null;
  const roomParam = isRoomCode(search.room) ? search.room : null;
  const startParam = isStartId(search.start) ? search.start : null;
  const [openPanel, setOpenPanel] = useState<PanelId | null>(null);

  // The routine's selected day lives in the URL too (`?day=Sun`), so a
  // reload, a Back gesture and a shared link all show the same day.
  const dayParam = isRoutineDay(search.day) ? search.day : null;

  function selectDay(day: Day) {
    void navigate({
      to: "/",
      search: (prev) => ({ ...prev, panel: "routine", day }),
    });
  }

  // Keep the URL and the open sheet in step, in both directions.
  useEffect(() => {
    setOpenPanel(panelParam);
  }, [panelParam]);

  useEffect(() => {
    setAllRooms(roomsResource.get());
    return roomsResource.subscribe(setAllRooms);
  }, []);
  useEffect(() => {
    setAllBuildings(buildingsResource.get());
    return buildingsResource.subscribe(setAllBuildings);
  }, []);
  useEffect(() => {
    setAllTeachers(teachersResource.get());
    return teachersResource.subscribe(setAllTeachers);
  }, []);
  useEffect(() => {
    setRoutines(routinesResource.get());
    return routinesResource.subscribe(setRoutines);
  }, []);
  useEffect(() => {
    setAdmins(adminsResource.get());
    return adminsResource.subscribe(setAdmins);
  }, []);

  useEffect(() => {
    setMounted(true);
    setLastSynced(new Date());
    const updated = () => setLastSynced(new Date());
    const events = [
      "sohoj:rooms-changed",
      "sohoj:buildings-changed",
      "sohoj:routines-changed",
      "sohoj:teachers-changed",
      "sohoj:admins-changed",
    ];
    events.forEach((e) => window.addEventListener(e, updated));
    return () => events.forEach((e) => window.removeEventListener(e, updated));
  }, []);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const { updates: classUpdates, unreadCount } = useClassUpdates(studentProfile);
  const updateBanner = summarizeForBanner(classUpdates);

  // Entry gate: login first, then class profile, then the app.
  useEffect(() => {
    if (authLoading) return;
    if (!user) return; // signed-out visitors see the landing page
    const saved = parseStudent(safeGet(STUDENT_KEY));
    if (!saved) {
      // The local cache is empty. The class profile may still be on the
      // server — a returning user on a new phone has no cache yet — so the
      // server copy is read before asking for the details again.
      let active = true;
      void loadStudentProfile(user.id).then((remote) => {
        if (!active) return;
        if (!remote) {
          // No class details anywhere — send the user to the setup screen,
          // which collects them before the dashboard opens.
          void navigate({ to: "/setup", replace: true });
          return;
        }
        const merged = { ...remote, email: user.email ?? remote.email };
        safeSet(STUDENT_KEY, JSON.stringify(merged));
        setStudentProfile(merged);
        setInstituteId(merged.instituteId);
        setFormInstituteId(merged.instituteId);
      });
      return () => {
        active = false;
      };
    }
    setStudentProfile(saved);
    setInstituteId(saved.instituteId);
    setFormInstituteId(saved.instituteId);
    return undefined;
  }, [authLoading, user, navigate]);

  /**
   * Opens the building sheet for a scanned QR code.
   *
   * The building and the room live in the URL, so the sheet closes with the
   * phone Back button and a link to it can be shared or reloaded.
   */
  const openBuildingSheet = useCallback(
    (buildingId: string, roomCode?: string | null) => {
      void navigate({
        to: "/",
        search: (prev) => {
          const next = { ...prev, panel: "building" as const, building: buildingId };
          if (roomCode) next.room = roomCode;
          else delete next.room;
          return next;
        },
      });
    },
    [navigate],
  );

  /**
   * Opens the route sheet with a destination already chosen.
   *
   * A building QR gives the destination; a checkpoint QR also gives the
   * start, so the student only has to confirm the walk.
   */
  const openRouteSheet = useCallback(
    (buildingId: string, checkpointId?: string | null) => {
      void navigate({
        to: "/",
        search: (prev) => {
          const next = { ...prev, panel: "route" as const, building: buildingId };
          if (checkpointId) next.start = checkpointId;
          else delete next.start;
          return next;
        },
      });
    },
    [navigate],
  );

  useEffect(() => {
    // Shared QR links: /?qr=SOHOJ1|rpi|academic|building. A QR scan can land
    // here before sign-in, so this runs for every visitor.
    try {
      const target = decodeQr(new URLSearchParams(window.location.search).get("qr"));
      if (target && INSTITUTES.some((i) => i.id === target.instituteId)) {
        setInstituteId(target.instituteId);
        setFormInstituteId(target.instituteId);
        // A shared link opens the same building sheet a scan does.
        openBuildingSheet(target.buildingId, target.kind === "room" ? target.room : null);
        logEvent("qr_scan", { kind: "link" });
      }
    } catch {
      /* ignore bad link */
    }
  }, [openBuildingSheet]);

  useEffect(() => {
    // Background revalidation from Supabase; offline serves the local cache.
    // A signed-out visitor is on the landing page, which ships no data
    // fetching (DESIGN.md §15.1), so the sync waits for a session.
    if (!user) return;
    startSync();
    logEvent("app_open");
  }, [user]);

  const buildingStore = useMemo<BuildingStore>(
    () => groupByInstitute(allBuildings),
    [allBuildings],
  );
  const store = useMemo<LocationStore>(
    () => mergeRoutineRooms(groupByInstitute(allRooms), routines),
    [allRooms, routines],
  );
  const teacherStore = useMemo<TeacherStore>(() => groupByInstitute(allTeachers), [allTeachers]);

  const institute = INSTITUTES.find((i) => i.id === instituteId) ?? INSTITUTES[0];
  const noticesApi = useNotices(institute.id);
  const refreshNotices = noticesApi.refresh;
  useEffect(() => {
    if (!user) return;
    void refreshNotices();
    const timer = window.setInterval(() => void refreshNotices(), 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user, institute.id, refreshNotices]);

  const buildings = buildingStore[institute.id] ?? institute.buildings;
  const locations = useMemo(() => store[institute.id] ?? institute.locations, [store, institute]);
  const isAdmin = adminRole.isAdmin;
  const isSuper = adminRole.isSuper;
  const allowedInstituteIds = adminRole.allowedInstituteIds;
  const profile = adminRole.isAdmin
    ? { instituteId: adminRole.isSuper ? "all" : (allowedInstituteIds[0] ?? "") }
    : null;
  const profileInstituteId = profile?.instituteId ?? null;
  const instituteRoutines = routines.filter((r) => r.instituteId === institute.id);

  // The shared clock. Using it keeps the live list and the journey in step
  // with the status card, and it gives a stable value between renders so the
  // memos below are not invalidated on every render.
  const now = useNow(30_000);
  const liveNow = currentClasses(instituteRoutines, now);
  const studentJourney = useMemo(
    () => (studentProfile ? nextClassJourney(studentProfile, now, buildings) : null),
    [studentProfile, now, buildings],
  );
  const studentRoutine = useMemo(
    () => (studentProfile ? matchRoutine(studentProfile) : null),
    [studentProfile],
  );
  const start = ALL_START_POINTS.find((s) => s.id === startId) ?? MAIN_GATE;
  const startOptions =
    startId === QR_START_POINT.id ? [...START_POINTS, QR_START_POINT] : START_POINTS;

  function openSheet(panel: PanelId) {
    void navigate({
      to: "/",
      search: (prev) => ({ ...prev, panel }),
    });
  }

  function closeSheet() {
    void navigate({
      to: "/",
      search: (prev) => {
        const next = { ...prev };
        delete next.panel;
        return next;
      },
    });
  }

  function changeStart(value: string) {
    if (value.startsWith("b:")) {
      const id = value.slice(2);
      const building = buildings.find((b) => b.id === id);
      if (!building) return;
      setStartBuildingId(id);
      const nearest = (Object.entries(building.distance) as [StartPointId, number][]).sort(
        (a, b) => a[1] - b[1],
      )[0]?.[0];
      setStartId(nearest ?? "main-gate");
      return;
    }
    setStartBuildingId(null);
    setStartId(value as StartPointId);
  }

  function changeInstitute(id: string) {
    setInstituteId(id);
    setSelectedId(null);
    setStartBuildingId(null);
  }

  function commit(next: LocationStore) {
    roomsResource.set(
      Object.values(next)
        .flat()
        .map((r) => ({ ...r, instituteId: institute.id })),
    );
  }

  function saveLocation(targetInstituteId: string, loc: CampusLocation) {
    if (!isAdmin) return;
    const isEdit = editing !== null;
    commit(upsertLocation(store, targetInstituteId, loc));
    void upsertRoomRow({ ...loc, instituteId: targetInstituteId }).catch(() => {});
    toast.success(isEdit ? `${loc.name} updated` : `${loc.name} added to the map`, {
      description: "এখন সার্চে দেখা যাবে",
    });
    setEditing(null);
  }

  function removeLocation(targetInstituteId: string, loc: CampusLocation) {
    if (!isAdmin) return;
    commit(deleteLocation(store, targetInstituteId, loc.id));
    void removeRoomRow(loc.id).catch(() => {});
    if (selectedId === loc.id) setSelectedId(null);
    toast.success(`${loc.name} deleted`);
  }

  function addAdmin(email: string, instituteId: string) {
    if (!isSuper || !adminEmail) return;
    const result = addInstituteAdmin(admins, email, instituteId, adminEmail);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    adminsResource.set(result.accounts);
    void addAdminByEmail(email, instituteId).catch(() => {});
    toast.success(`${email} added`, { description: "Ekhon ei institute access pabe" });
  }

  function removeAdmin(email: string) {
    if (!isSuper) return;
    const next = removeInstituteAdmin(admins, email);
    adminsResource.set(next);
    const target = admins.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
    if (target?.addedBy && target.addedBy !== "system")
      void removeAdminRow(target.addedBy).catch(() => {});
    toast.success(`${email} removed`);
  }

  function commitBuildings(next: BuildingStore) {
    buildingsResource.set(
      Object.values(next)
        .flat()
        .map((b) => ({ ...b, instituteId: institute.id, isCustom: true })),
    );
  }

  function saveBuilding(building: Building) {
    if (!isAdmin) return;
    commitBuildings(upsertBuilding(buildingStore, institute.id, building));
    void upsertBuildingRow({ ...building, instituteId: institute.id, isCustom: true }).catch(
      () => {},
    );
    toast.success(`${building.name} saved`, {
      description: "এই ভবনের নিচে এখন রুম যোগ করা যাবে",
    });
  }

  function removeBuilding(buildingId: string) {
    const name = buildings.find((b) => b.id === buildingId)?.name ?? "Building";
    commitBuildings(deleteBuilding(buildingStore, institute.id, buildingId));
    void removeBuildingRow(`${institute.id}-${buildingId}`).catch(() => {});
    toast.success(`${name} removed`);
  }

  function commitTeachers(next: TeacherStore) {
    teachersResource.set(Object.values(next).flat());
  }

  async function saveTeacher(teacher: Teacher, targetInstituteId: string): Promise<boolean> {
    if (!isAdmin) return false;
    const scoped = teacherForSave(teacher, targetInstituteId);
    try {
      await upsertTeacherRow(scoped);
    } catch {
      toast.error("Teacher save hoy ni — আবার চেষ্টা করুন / Could not save teacher");
      return false;
    }
    commitTeachers(upsertTeacher(teacherStore, targetInstituteId, scoped));
    toast.success(`${teacher.name} saved`, { description: "Teachers page-e dekha jay" });
    return true;
  }

  async function removeTeacher(id: string, targetInstituteId: string) {
    try {
      await removeTeacherRow(id);
    } catch {
      toast.error("Teacher remove hoy ni — আবার চেষ্টা করুন / Could not remove teacher");
      return;
    }
    commitTeachers(deleteTeacher(teacherStore, targetInstituteId, id));
    toast.success("Teacher removed");
  }

  // Admin users land on their own institute.
  useEffect(() => {
    if (profileInstituteId && profileInstituteId !== "all") {
      setInstituteId(profileInstituteId);
      setFormInstituteId(profileInstituteId);
    }
  }, [profileInstituteId]);

  async function handleLogout() {
    setPanelOpen(false);
    await signOut();
    toast("Signed out");
  }

  // The global tab bar opens the admin drawer through this event.
  useEffect(() => {
    const open = () => setPanelOpen(true);
    window.addEventListener(OPEN_ADMIN_EVENT, open);
    return () => window.removeEventListener(OPEN_ADMIN_EVENT, open);
  }, []);

  function openAddForm(targetInstituteId: string) {
    setEditing(null);
    setFormInstituteId(targetInstituteId);
    setFormOpen(true);
  }

  function openEditForm(targetInstituteId: string, loc: CampusLocation) {
    setEditing({ instituteId: targetInstituteId, location: loc });
    setFormInstituteId(targetInstituteId);
    setFormOpen(true);
  }

  const handleQrDetected = useCallback(
    (target: QrTarget) => {
      // A code from another institute is not this student's data, so it is
      // refused rather than shown.
      if (!INSTITUTES.some((i) => i.id === target.instituteId)) {
        toast.error("এই QR কোডটি অন্য প্রতিষ্ঠানের", {
          description: "This QR code belongs to a different institute.",
        });
        return;
      }
      setInstituteId(target.instituteId);
      setFormInstituteId(target.instituteId);
      setSelectedId(null);
      setStartBuildingId(target.buildingId);
      setStartId(target.buildingId === "academic" ? QR_START_POINT.id : "main-gate");
      logEvent("qr_scan", { kind: "scan" });
      // The building is opened through the URL, so the sheet closes with the
      // phone Back button and can be shared or reloaded.
      openBuildingSheet(target.buildingId, target.kind === "room" ? target.room : null);
      toast.success("Building found", {
        description: "এই ভবনের রুম, ক্লাস ও শিক্ষক দেখা যাচ্ছে",
      });
    },
    [openBuildingSheet],
  );

  function openLocation(id: string) {
    const loc = Object.values(store)
      .flat()
      .find((l) => l.id === id);
    if (loc) logEvent("search", { room: loc.name });
    setSelectedId(id);
  }

  // The greeting depends on the Dhaka time of day, so it is only rendered
  // after mount. The server and the first client render stay identical.
  const greeting = useMemo(() => {
    if (!mounted) return null;
    const hour =
      Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Dhaka",
          hour: "2-digit",
          hour12: false,
        }).format(now),
      ) % 24;
    if (hour < 12) return { bn: "শুভ সকাল", en: "Good morning" };
    if (hour < 17) return { bn: "শুভ দুপুর", en: "Good afternoon" };
    return { bn: "শুভ সন্ধ্যা", en: "Good evening" };
  }, [mounted, now]);

  // Today's date, in Dhaka. Only the desktop header shows it — the phone
  // header has no room for it and stays as it was.
  const todayLabel = useMemo(() => {
    if (!mounted) return null;
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: "Asia/Dhaka",
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(now);
  }, [mounted, now]);

  const { online } = useConnectivity();
  const [queued, setQueued] = useState(0);
  useEffect(() => subscribeOutbox((entries) => setQueued(entries.length)), []);

  // A verified probe, not navigator.onLine: the latter reports true on a
  // captive portal and on a Wi-Fi network with no backhaul, so a screen that
  // trusted it would claim to be online while nothing loaded.
  const offline = mounted && !online;

  const syncLabel = useMemo(() => {
    if (offline) {
      return lastSynced.getTime() > 0
        ? `অফলাইন — সর্বশেষ সিঙ্ক ${lastSynced.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })} / Offline — last synced`
        : "অফলাইন / Offline";
    }
    if (syncStatus.state === "syncing") return "সিঙ্ক হচ্ছে… / Syncing…";
    if (syncStatus.state === "ready") {
      return `অফলাইনে প্রস্তুত ✓ ${lastSynced.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })} / Offline ready ✓`;
    }
    return "সিঙ্ক করুন / Sync now";
  }, [offline, lastSynced, syncStatus.state]);

  // How many notices are new. The count is only shown once the list has
  // loaded, so a tile never shows a made-up number.
  const noticeCount = noticesApi.loading ? null : noticesApi.notices.length;

  const noticeList = useMemo(
    () => noticesApi.notices.filter((n) => n.instituteId === institute.id),
    [noticesApi.notices, institute.id],
  );

  // Today's class count, for the routine tile. It needs the clock, so it is
  // null until the mount and the tile shows a skeleton.
  const routineCount = useMemo(() => {
    if (!mounted || !studentRoutine) return null;
    return todayClassCount(studentRoutine, now);
  }, [mounted, studentRoutine, now]);

  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center px-4">
          <Logo variant="icon" size={40} className="animate-pulse motion-reduce:animate-none" />
        </div>
      }
    >
      {/* The signed-out landing page gets the marketing background and the
          pitch panel. A signed-in student gets the shell, so their dashboard
          uses the full width instead. */}
      <div
        className={
          user
            ? "min-h-screen md:px-6 lg:px-0 lg:py-0"
            : "bg-desk min-h-screen md:px-6 lg:flex lg:items-start lg:justify-center lg:gap-12 lg:px-10 lg:py-10"
        }
      >
        {/* Desktop pitch panel — the marketing panel is for signed-out
            visitors only; a signed-in student has the shell sidebar. */}
        <aside className={`hidden max-w-sm pt-16 xl:block ${user ? "xl:hidden" : ""}`}>
          <Logo variant="icon" size={36} className="size-14" />
          <h1 className="mt-6 text-4xl font-bold leading-tight text-primary">
            Every room,
            <br />
            one <span className="text-emerald">campus</span> path.
          </h1>
          <p className="mt-4 font-bangla text-lg text-muted-foreground">
            বাংলাদেশের পলিটেকনিক শিক্ষার্থীদের জন্য স্মার্ট ক্যাম্পাস নেভিগেশন।
          </p>
          <ul className="mt-8 space-y-3 text-sm text-foreground">
            {[
              [WifiOff, "Works offline after one online visit"],
              [QrCode, "QR checkpoints find where you stand"],
              [LocateFixed, "Rooms verified by the campus admin"],
            ].map(([Icon, text]) => {
              const I = Icon as typeof WifiOff;
              return (
                <li key={text as string} className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-card text-primary shadow-[var(--shadow-card)]">
                    <I className="size-4" />
                  </span>
                  {text as string}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* App frame. The shell owns the navigation, so the content column is
            free to use the full container width instead of a phone shape.

            On a phone and a tablet the frame keeps its card shape: a rounded
            panel on the page background, which is what a tablet has room for.
            From a laptop up the shell already provides the page background and
            the sidebar, so a second card inside it only adds a border, a
            shadow and a strip of empty space below the fold — the frame is
            dropped and the content sits directly in the shell's own container
            (DESIGN.md §7.1: the column stops growing at 1280px, 1440px on a
            wide screen). */}
        <div className="w-full max-w-md bg-background pb-[env(safe-area-inset-bottom)] md:max-w-3xl md:rounded-3xl md:border md:border-border md:shadow-[var(--shadow-float)] lg:max-w-none lg:rounded-none lg:border-0 lg:bg-transparent lg:pb-0 lg:shadow-none">
          <Onboarding />

          {/* The shell's <main> already reserves the room the bottom tab bar
              needs on a phone, so this wrapper adds no padding of its own.
              Two stacked reserves pushed the last tile past the fold. */}
          <div className="home-column">
            {/* Slim header: logo, greeting, institute pill, sync dot. */}
            <header className="flex items-center gap-3">
              {/* The shell's sidebar already carries the brand mark from a
                  laptop up, so the header does not repeat it. */}
              <Logo variant="icon" size={32} className="lg:hidden" />
              <div className="min-w-0 flex-1">
                {greeting ? (
                  <>
                    <p className="font-bangla truncate text-sm font-semibold leading-tight lg:text-2xl lg:tracking-tight">
                      {greeting.bn}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground lg:mt-1 lg:text-sm">
                      {/* On a desktop the header has room to say what day it is,
                          which the phone header has never had. */}
                      {todayLabel ? (
                        <>
                          <span className="lg:hidden">{greeting.en}</span>
                          <span className="hidden lg:inline">{todayLabel}</span>
                        </>
                      ) : (
                        greeting.en
                      )}
                    </p>
                  </>
                ) : (
                  <div className="space-y-1" aria-hidden="true">
                    <div className="h-4 w-24 animate-pulse rounded-full bg-muted lg:h-7 lg:w-40" />
                    <div className="h-3 w-16 animate-pulse rounded-full bg-muted" />
                  </div>
                )}
              </div>

              {/* The institute pill. For a super admin it opens the picker;
                  for a student it is informational. */}
              {isAdmin && isSuper ? (
                <InstitutePicker
                  value={instituteId}
                  groups={INSTITUTE_GROUPS}
                  onChange={changeInstitute}
                />
              ) : (
                <span className="inline-flex h-9 max-w-[9rem] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[11px] font-semibold lg:max-w-[16rem] lg:px-3.5 lg:text-xs">
                  <Building2 className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate">{institute.name}</span>
                </span>
              )}

              {/* The sync dot. It is a button, so tapping it says when the
                  data was last synced, and while online it triggers a sync. */}
              <button
                type="button"
                onClick={() => {
                  if (offline) {
                    toast(syncLabel, {
                      description:
                        queued > 0
                          ? `${queued}টি পরিবর্তন পাঠানোর অপেক্ষায় / ${queued} change(s) waiting to send`
                          : "Showing the data already on this device · এই ডিভাইসে থাকা ডেটা দেখানো হচ্ছে",
                    });
                    return;
                  }
                  void syncNow(user?.id ?? null).then((next) => {
                    toast(
                      next.state === "ready"
                        ? `অফলাইনে প্রস্তুত ✓ / Offline ready ✓`
                        : "সিঙ্ক সম্পন্ন হয়নি / Sync did not complete",
                      {
                        description: `${next.done}/${next.total} steps · ${new Date(
                          next.at,
                        ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
                      },
                    );
                  });
                }}
                aria-label={syncLabel}
                className="relative grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {offline ? (
                  <WifiOff className="size-4 text-destructive" />
                ) : (
                  <CheckCircle2 className="size-4 text-emerald" />
                )}
                {queued > 0 && (
                  <span
                    className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground"
                    aria-label={`${queued} queued changes`}
                  >
                    {queued}
                  </span>
                )}
              </button>
            </header>

            {/* The alert strip. It renders nothing — and takes no space —
                when no update is relevant today or tomorrow. */}
            <HomeAlertStrip banner={updateBanner} />

            {/* The status card and the tiles. On a phone the card sits above
                the grid; from a tablet up the card moves beside it.
                The row is top-aligned rather than centred: the frame is as
                tall as the viewport, so centring left a band of empty card
                below the content. The card takes its own height and the
                tiles fill the rest of the column, so a short status (all
                classes done) does not leave a tall empty box.

                From a laptop up the card is the page's hero and takes the
                full column width, with the tiles in a four-across grid
                beneath it. Side by side — the arrangement below 1024px — the
                card was left in a narrow column with the tile grid squeezed
                into the other half, which is what made the tiles unreadable
                at a desktop width. */}
            <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 lg:mt-8 lg:gap-6">
              <HomeStatusCard
                profile={studentProfile}
                leaveAt={studentJourney?.leaveAt ?? null}
                walkMinutes={studentJourney?.next ? studentJourney.walkingMinutes : null}
                onOpenJourney={() => openSheet("journey")}
              />

              <HomeTiles
                routineCount={routineCount}
                unreadCount={unreadCount}
                liveCount={liveNow.length}
                noticeCount={noticeCount}
                onOpenPanel={openSheet}
                onScan={() => setQrOpen(true)}
              />
            </div>

            <InstallHint />
          </div>
        </div>

        {/* The detail sheets. Each body is loaded on demand, so the Home
            route bundle stays small. */}
        <DetailSheet
          open={openPanel === "journey"}
          onOpenChange={(o) => !o && closeSheet()}
          title="ধাপে ধাপে / Journey"
        >
          <JourneySheetBody
            profile={studentProfile}
            journey={studentJourney}
            buildings={buildings}
          />
        </DetailSheet>

        <DetailSheet
          open={openPanel === "live"}
          onOpenChange={(o) => !o && closeSheet()}
          title="এখন ক্যাম্পাসে / Live on campus"
        >
          <LiveSheetBody live={liveNow} />
        </DetailSheet>

        <DetailSheet
          open={openPanel === "notices"}
          onOpenChange={(o) => !o && closeSheet()}
          title="নোটিশ / Notices"
        >
          <NoticesSheetBody
            notices={noticeList}
            loading={noticesApi.loading}
            error={noticesApi.error ?? ""}
            onRefresh={() => void noticesApi.refresh()}
          />
        </DetailSheet>

        <DetailSheet
          open={openPanel === "places"}
          onOpenChange={(o) => !o && closeSheet()}
          title="জায়গা খুঁজুন / Places"
        >
          <PlacesSheetBody
            buildings={buildings}
            locations={locations}
            onScan={() => setQrOpen(true)}
          />
        </DetailSheet>

        {/* The building a QR code points at: its rooms, what is happening in
            them, and the teachers who teach there. */}
        <DetailSheet
          open={openPanel === "building"}
          onOpenChange={(o) => !o && closeSheet()}
          title="ভবনের তথ্য / Building details"
          // The room list is a narrow list, so the default sheet width fits.
        >
          {buildingParam && (
            <BuildingSheetBody
              buildingId={buildingParam}
              locations={locations}
              buildings={buildings}
              routines={instituteRoutines}
              highlightRoomCode={roomParam}
              onDirections={(id, room) => {
                closeSheet();
                openRouteSheet(id, room);
              }}
            />
          )}
        </DetailSheet>

        {/* The walking route between two places. */}
        <DetailSheet
          open={openPanel === "route"}
          onOpenChange={(o) => !o && closeSheet()}
          title="পথ / Walking route"
        >
          <PlacesSheetBody
            buildings={buildings}
            locations={locations}
            destinationBuildingId={buildingParam}
            startFromCheckpointId={startParam}
            onScan={() => setQrOpen(true)}
          />
        </DetailSheet>

        {/* The campus map. Only the institutes that have a drawn map get one;
            the others fall back to the Google map embed the campus link
            points at, which is the same fallback `CampusMap` uses. */}
        <DetailSheet
          open={openPanel === "map"}
          onOpenChange={(o) => !o && closeSheet()}
          title="ক্যাম্পাস ম্যাপ / Campus map"
          // The campus map is a wide drawing, so the panel is wider than the
          // default one a list or a form gets.
          sheetWidth="sm:max-w-[560px]"
        >
          <MapSheetBody institute={institute} buildings={buildings} locations={locations} />
        </DetailSheet>

        {/* Today's routine. The routine has no route of its own — it used to
            be a tab inside the Home page — so it opens in a sheet. */}
        <DetailSheet
          open={openPanel === "routine"}
          onOpenChange={(o) => !o && closeSheet()}
          title="আজকের রুটিন / Today's routine"
          // The routine grid is wide: a table of periods and subjects.
          sheetWidth="sm:max-w-[640px]"
        >
          <RoutineSheetBody
            profile={studentProfile}
            instituteId={institute.id}
            isSuper={isSuper}
            teachers={allTeachers}
            {...(dayParam ? { selectedDay: dayParam } : {})}
            onSelectDay={selectDay}
          />
        </DetailSheet>

        <QrScannerDialog open={qrOpen} onOpenChange={setQrOpen} onDetected={handleQrDetected} />
        {isAdmin && adminEmail && (
          <>
            <AdminPanel
              open={panelOpen}
              onOpenChange={setPanelOpen}
              email={adminEmail}
              store={store}
              currentInstituteId={institute.id}
              isSuper={isSuper}
              allowedInstituteIds={allowedInstituteIds}
              admins={admins}
              buildings={buildings}
              teacherStore={teacherStore}
              onLogout={handleLogout}
              onAdd={openAddForm}
              onEdit={openEditForm}
              onDelete={removeLocation}
              onAddAdmin={addAdmin}
              onRemoveAdmin={removeAdmin}
              onSaveBuilding={saveBuilding}
              onDeleteBuilding={removeBuilding}
              onSaveTeacher={saveTeacher}
              onDeleteTeacher={removeTeacher}
              noticesApi={noticesApi}
            />
            <LocationFormDialog
              open={formOpen}
              onOpenChange={(o) => {
                setFormOpen(o);
                if (!o) setEditing(null);
              }}
              defaultInstituteId={formInstituteId}
              buildingStore={buildingStore}
              editing={editing}
              onSave={saveLocation}
            />
          </>
        )}
      </div>
    </Suspense>
  );
}

/** The institute pill of the header. Only a super admin can change it. */
function InstitutePicker({
  value,
  groups,
  onChange,
}: {
  value: string;
  groups: InstituteGroup[];
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = INSTITUTES.find((i) => i.id === value) ?? INSTITUTES[0];

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-9 max-w-[9rem] items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Building2 className="size-3.5 shrink-0 text-primary" />
        <span className="truncate">{current.name}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1 max-h-72 w-56 overflow-y-auto rounded-2xl border border-border bg-card p-1 shadow-[var(--shadow-float)]"
        >
          {groups.map((group) => (
            <div key={group.id}>
              <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {group.label}
              </p>
              {group.items.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onChange(i.id);
                    setOpen(false);
                  }}
                  className="block w-full rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-muted"
                >
                  {i.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** How many classes are on today's timetable, in Dhaka time. */
