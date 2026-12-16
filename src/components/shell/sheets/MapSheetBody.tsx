import { useState } from "react";
import { CampusMapSplit } from "@/components/shell/CampusMapSplit";
import { CampusMap } from "@/components/sohoj/CampusMap";
import type { Building, CampusLocation, Institute } from "@/lib/campus-data";

interface Props {
  /** The institute whose campus is drawn. */
  institute: Institute;
  buildings: Building[];
  locations: CampusLocation[];
}

/**
 * The body of the "campus map" sheet.
 *
 * It reuses the existing `CampusMapSplit` and `CampusMap`, so the map and the
 * building list are unchanged — only the place they live is different. Before
 * the Home redesign the map was a tab inside the Home places view; the tiles
 * now reach it directly.
 *
 * The map itself is a wide drawing, so it is the one panel that does not fit
 * a narrow sheet on a phone. The split view already handles that: below a
 * laptop width the map fills the sheet and the building list moves into a
 * bottom sheet of its own.
 */
export function MapSheetBody({ institute, buildings, locations }: Props) {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);

  const selectBuilding = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
  };

  return (
    <CampusMapSplit
      // The sheet is a narrow side panel even on a wide screen, so the map
      // and the building list stack: side by side they would share the
      // panel's width and every building name would be cut off.
      stacked
      map={
        <CampusMap
          // Only the campuses with a drawn map have one. The prop is omitted
          // rather than passed as undefined, and `CampusMap` falls back to
          // the satellite view when it is missing.
          {...(institute.map ? { map: institute.map } : {})}
          instituteName={institute.name}
          onSelectBuilding={selectBuilding}
        />
      }
      buildings={buildings}
      locations={locations}
      selectedBuildingId={selectedBuildingId}
      onSelectBuilding={selectBuilding}
    />
  );
}
