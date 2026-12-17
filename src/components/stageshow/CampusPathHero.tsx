import type { ReactNode } from "react";
import {
  Clock3,
  DoorOpen,
  Footprints,
  Home,
  MapPin,
  Map,
  QrCode,
  ShoppingBag,
  CalendarDays,
  User,
} from "lucide-react";
import { Stage } from "@/components/stageshow/kit/stage";
import { Phone } from "@/components/stageshow/kit/phone";
import { Text } from "@/components/stageshow/kit/window";
import { Collapse } from "@/components/stageshow/kit/motion/Collapse";
import { Roll } from "@/components/stageshow/kit/motion/Roll";
import { Count } from "@/components/stageshow/kit/motion/Count";
import { type Act } from "@/components/stageshow/kit/act";
import "@/components/stageshow/campus-path.look.css";
import "./campus-path-hero.css";

/**
 * The landing hero: the Campus Path app on a phone, with the Next Class
 * Journey lifted out of it.
 *
 * The story is one thing happening: the app knows the next class, knows how
 * long the walk takes, and tells the student the exact minute to leave.
 *
 * 1. The journey card is there on open: the class that is running, and the
 *    one coming next.
 * 2. The walk is measured: "6 min" counts down to the minute.
 * 3. The leave time is the payoff, and it holds: "Leave at 09:24".
 * 4. The route opens under it, step by step, and the phone shows the same
 *    journey on its own screen.
 *
 * Every string is fixed. The app's own routine for a real day at Rajshahi
 * Govt. Polytechnic (Physics-I in 2106, then Mathematics-I in 2302) is
 * written out by hand, so the render never asks for the time.
 */

/**
 * The class starts at 09:30. The app walks the student there and tells them
 * when to set out: six minutes for the walk, so leave at 09:24.
 *
 * The walk and the leave time are one fact, so they change together: when
 * the map's own distance says five minutes, the minute to leave is 09:25,
 * and the screen never shows the two disagreeing.
 */
type S = { route: boolean; walk: number };

const initial: S = { route: false, walk: 6 };

/** The minute to leave, for a walk of n minutes: the class starts at 09:30. */
const leaveAt = (n: number) => `09:${String(30 - n).padStart(2, "0")}`;

async function script(a: Act<S>) {
  // The journey is on screen from the first frame: it is what the app is for.
  await a.wait(900);

  // The walk is measured, from the campus map's own distances, and the
  // minute to leave moves with it: five minutes to the gate is a minute
  // later out the door.
  a.mark("walk");
  await a.wait(400);
  await a.set({ walk: 5 });
  await a.wait(1800);

  // The walk settles at six minutes, and the leave time is the answer
  a.mark("leave");
  await a.set({ walk: 6 });
  await a.wait(1400);

  // The route opens under the card, step by step
  a.mark("route");
  await a.set({ route: true });
  await a.wait(1700);

  // Hold the payoff, then let the route fold back so the loop has no seam
  await a.wait(2400);
  await a.set({ route: false });
  await a.wait(1400);
  await a.snap({ ...initial });
}

/** One step of the walking route. */
function Step({ icon, label, detail }: { icon: ReactNode; label: string; detail: string }) {
  return (
    <div className="cp-step">
      <span className="cp-step__icon">{icon}</span>
      <span className="cp-step__body">
        <Text className="cp-step__label">{label}</Text>
        <Text className="cp-step__detail">{detail}</Text>
      </span>
    </div>
  );
}

/**
 * The campus map, the way the app draws it: the walk as a path across the
 * campus, from the block you are in to the room you are going to.
 *
 * It is the app's own map, reduced to what the card has room for: a ground
 * of paths, two buildings, and the line between them. The path is drawn when
 * the route opens, so the card shows the walk rather than naming it.
 *
 * The geometry is the seeded campus: the non-departmental block and the
 * academic block, with the stair between them.
 */
function RouteMap({ open }: { open: boolean }) {
  return (
    <div className="cp-map" data-open={open || undefined}>
      <svg viewBox="0 0 208 86" className="cp-map__svg" aria-hidden="true">
        {/* The campus: a lawn with two buildings on it, and the path
            between them. The ground is drawn first, so everything else sits
            on it rather than beside it. */}
        <rect x="0" y="0" width="208" height="86" rx="8" className="cp-map__ground" />

        {/* The path between the two blocks */}
        <path
          d="M30 58 H78 V40 H140 V58 H176"
          className="cp-map__path"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* The walk: the same line, in the accent, drawn over the path */}
        <path
          d="M36 58 H78 V40 H140 V58 H170"
          className="cp-map__walk"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Where you are now: the non-departmental block */}
        <rect x="10" y="44" width="28" height="28" rx="6" className="cp-map__block" />
        <rect x="10" y="44" width="28" height="28" rx="6" className="cp-map__blockline" />
        <circle cx="36" cy="58" r="9.5" className="cp-map__herering" />
        <circle cx="36" cy="58" r="4.5" className="cp-map__here" />

        {/* Where you are going: the academic block, and the room in it */}
        <rect x="158" y="44" width="36" height="28" rx="6" className="cp-map__block" />
        <rect x="158" y="44" width="36" height="28" rx="6" className="cp-map__blockline" />
        <circle cx="168" cy="58" r="6" className="cp-map__dest" />
      </svg>

      <div className="cp-map__legend">
        <span className="cp-map__key">
          <span className="cp-map__dot cp-map__dot--here" />
          <Text className="cp-map__keytext">You</Text>
        </span>
        <span className="cp-map__key">
          <span className="cp-map__dot cp-map__dot--dest" />
          <Text className="cp-map__keytext">Room 2302</Text>
        </span>
        <span className="cp-map__key">
          <span className="cp-map__dot cp-map__dot--path" />
          <Text className="cp-map__keytext">280 m</Text>
        </span>
      </div>
    </div>
  );
}

/** The journey card that floats beside the phone. */
function JourneyCard({ s }: { s: S }) {
  return (
    <div className="cp-card">
      <div className="cp-card__head">
        <span className="cp-card__eyebrow">Next class journey</span>
        <span className="cp-card__day">Sunday · Sem 1</span>
      </div>

      <div className="cp-card__row">
        <span className="cp-card__headrow">
          <Text className="cp-card__label">Current class ends</Text>
          <span className="cp-card__time cp-card__time--quiet">09:18</span>
        </span>
        <span className="cp-card__subjectline">
          <Text className="cp-card__subject">Physics-I</Text>
          <Text className="cp-card__room">Room 2106</Text>
        </span>
        <Text className="cp-card__sub">SYED MAHMUDUN NABI KHONDKER</Text>
      </div>

      <div className="cp-card__row cp-card__row--next">
        <span className="cp-card__headrow">
          <Text className="cp-card__label cp-card__label--next">Next class starts</Text>
          <span className="cp-card__time">09:30</span>
        </span>
        <span className="cp-card__subjectline">
          <Text className="cp-card__subject">Mathematics-I</Text>
          <Text className="cp-card__room">Room 2302</Text>
        </span>
        <Text className="cp-card__sub">MD. ABDUR RAZZAK</Text>
      </div>

      <div className="cp-card__row cp-card__row--walk">
        <div className="cp-card__body cp-card__body--walk">
          <span className="cp-tile cp-tile--walk">
            <Footprints size={13} strokeWidth={1.9} />
          </span>
          <div className="cp-card__bodytext">
            <Text className="cp-card__label cp-card__label--walk">Walking time</Text>
            <span className="cp-card__walk">
              <Count value={s.walk} duration={520} format={(n) => `${n} min`} />
            </span>
          </div>
        </div>
        <div className="cp-card__body cp-card__body--leave">
          <Text className="cp-card__label cp-card__label--leave">Leave at</Text>
          <span className="cp-card__leave">
            {/* The leave time is the walk's own consequence: the class starts
                at 09:30, so it is derived, never typed. The two numbers
                cannot disagree. */}
            <Roll>{leaveAt(s.walk)}</Roll>
          </span>
        </div>
      </div>

      {/* The campus map, with the walk drawn on it. It sits under the card's
          figures and fills the space the card would otherwise leave empty,
          so the card and the phone reach the crop together. */}
      <RouteMap open={s.route} />

      <div className="cp-card__foot">
        <MapPin size={11} strokeWidth={2} />
        <Text className="cp-card__foottext">From the campus map · 280 m</Text>
      </div>

      {/* The route, the card's last word. It opens under the card's figures
          and runs past the crop, the way the phone does, so the picture ends
          in the direction the student walks. Nothing sits below it, so the
          route's arrival never lands on top of anything. */}
      <div className="cp-card__route">
        <Collapse open={s.route} reveal="drop" from="above">
          <div className="cp-route">
            <Step
              icon={<Footprints size={12} strokeWidth={1.9} />}
              label="Walk out"
              detail="Non-departmental block · 75 m"
            />
            <Step
              icon={<MapPin size={12} strokeWidth={1.9} />}
              label="Second floor"
              detail="Stairs beside the main gate"
            />
            <Step
              icon={<DoorOpen size={12} strokeWidth={1.9} />}
              label="Room 2302"
              detail="Mathematics-I · 09:30"
            />
          </div>
        </Collapse>
      </div>
    </div>
  );
}

/** What the phone's own screen shows: the same journey, in the app. */
function PhoneScreen({ s }: { s: S }) {
  return (
    <div className="cp-app">
      <div className="cp-app__head">
        <Text className="cp-app__title">Today</Text>
        <Text className="cp-app__day">Sunday</Text>
      </div>

      <div className="cp-now">
        <Text className="cp-now__eyebrow">Right now</Text>
        <Text className="cp-now__subject">Physics-I</Text>
        <Text className="cp-now__sub">SYED MAHMUDUN NABI KHONDKER</Text>
        <span className="cp-now__chip">Room 2106</span>
        <span className="cp-now__bar">
          <span className="cp-now__fill" />
        </span>
      </div>

      <div className="cp-next">
        <Text className="cp-next__label">পরবর্তী ক্লাস / Next class</Text>
        <Text className="cp-next__subject">Mathematics-I</Text>
        <span className="cp-next__sub">
          Room 2302 · walk{" "}
          <span className="cp-next__count">
            <Count value={s.walk} duration={520} format={(n) => `${n} min`} />
          </span>
        </span>
        <span className="cp-next__leave">
          Leave at <Roll>{leaveAt(s.walk)}</Roll>
        </span>

        {/* The route, inside the app. The wide design shows it on the card
            beside the phone; the compact design has no room for a second
            object, so the app shows it on its own. */}
        <Collapse open={s.route} reveal="drop" from="above">
          <div className="cp-next__route">
            <Step
              icon={<Footprints size={12} strokeWidth={1.9} />}
              label="Walk out"
              detail="Non-departmental block · 75 m"
            />
            <Step
              icon={<MapPin size={12} strokeWidth={1.9} />}
              label="Second floor"
              detail="Stairs beside the main gate"
            />
            <Step
              icon={<DoorOpen size={12} strokeWidth={1.9} />}
              label="Room 2302"
              detail="Mathematics-I · 09:30"
            />
          </div>
        </Collapse>
      </div>

      <div className="cp-actions">
        {[
          { label: "Scan QR", icon: <QrCode size={13} strokeWidth={1.9} /> },
          { label: "Campus map", icon: <Map size={13} strokeWidth={1.9} /> },
          { label: "Routine", icon: <CalendarDays size={13} strokeWidth={1.9} /> },
        ].map((a) => (
          <span key={a.label} className="cp-action">
            <span className="cp-action__icon">{a.icon}</span>
            <Text className="cp-action__label">{a.label}</Text>
          </span>
        ))}
      </div>

      <div className="cp-upcoming">
        <Text className="cp-upcoming__head">Later today</Text>
        <div className="cp-upcoming__row">
          <Text className="cp-upcoming__subject">Basic Electricity</Text>
          <Text className="cp-upcoming__room">Room 5208 · 11:00</Text>
        </div>
        <div className="cp-upcoming__row">
          <Text className="cp-upcoming__subject">Physics-I</Text>
          <Text className="cp-upcoming__room">Room 2106 · 01:15</Text>
        </div>
        <div className="cp-upcoming__row">
          <Text className="cp-upcoming__subject">Mathematics-I</Text>
          <Text className="cp-upcoming__room">Room 2302 · 02:00</Text>
        </div>
      </div>

      <div className="cp-tabs">
        {[
          { label: "Home", icon: <Home size={13} strokeWidth={1.9} /> },
          { label: "Now", icon: <Clock3 size={13} strokeWidth={1.9} /> },
          { label: "Map", icon: <MapPin size={13} strokeWidth={1.9} /> },
          { label: "Shop", icon: <ShoppingBag size={13} strokeWidth={1.9} /> },
          { label: "You", icon: <User size={13} strokeWidth={1.9} /> },
        ].map((t, i) => (
          <span key={t.label} className="cp-tab" data-on={i === 0 || undefined}>
            <span className="cp-tab__icon">{t.icon}</span>
            <Text className="cp-tab__label">{t.label}</Text>
          </span>
        ))}
      </div>
    </div>
  );
}

export function CampusPathHero({
  /** The width below which the narrow design takes over.
   *
   *  The default is the wide design's own width: at that point the stage
   *  cannot show the device pair without shrinking it, so it draws the
   *  narrow design instead. A page that gives the stage a slightly
   *  narrower box can lower this and let the wide design scale down into
   *  it, which keeps the journey card in the picture. */
  compactBelow = 560,
}: {
  compactBelow?: number;
} = {}) {
  return (
    <Stage<S>
      width={560}
      height={460}
      compact={{ below: compactBelow, width: 358, height: 520 }}
      theme="dark"
      initial={initial}
      poster={{ ...initial, route: true }}
      script={script}
      className="cp-hero cp-look"
    >
      {(s, _rect, layout) => (
        <>
          <div className="cp-hero__wash" />
          <Phone width={300} className="cp-phone" dark time="9:41">
            <PhoneScreen s={s} />
          </Phone>
          {/* The card is the wide design's second object. The narrow design
              has no room for it: the app carries the journey on its own. */}
          {layout === "wide" && <JourneyCard s={s} />}
        </>
      )}
    </Stage>
  );
}
