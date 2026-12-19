# Trafficity Game Module Catalog

> Auto-generated from `trafficity@1.0.0+07f3ce4a8f` (`dist/Router.2fbef894.js` + `dist/transit-city-game.c7b2407b.js`) via `npm run catalog-modules`.
> Lists **801** non-vendor Trafficity game modules with their Parcel IDs and exported symbols so both humans and agents can locate any subsystem without reverse-engineering `app.asar` from scratch.

## Buildings, Extrusions & Garages (88)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `hwkm7` | Router | 2.9 KB | `ACCESS_CATEGORY_ICON_VIEWBOX_WIDTH`, `ACCESS_CATEGORY_ICON_VIEWBOX_HEIGHT`, `ACCESS_COMMERCIAL_BUILDING_COLOR`, `ACCESS_INDUSTRIAL_BUILDING_COLOR`, `ACCESS_CATEGORY_ICON_PATHS`, `getAccessCategoryIconRed` |
| `4nkf2` | Router | 23.4 KB | `BUILDING_DEFINITIONS`, `getBuildingDefaultColor`, `getBuildingDefinition` |
| `phDvr` | Router | 1.4 KB | `BUILDING_FOOTPRINT_OUTLINE_DENIED_COLOR`, `createBuildingFootprintOutlineGraphics`, `updateBuildingFootprintOutlineGraphics`, `removeBuildingFootprintOutlineGraphics`, `updateBuildingFootprintOutlineVisibility` |
| `dQ2e2` | Router | 1.6 KB | `BUILDING_ICON_PADDING`, `BUILDING_PREVIEW_SVG_SIZE`, `BUILDING_PACK_PROGRESS_ICON_SIZE_PX`, `BUILDING_PREVIEW_INDIVIDUAL_SCALE_MIX`, `getBuildingPreviewLayout`, `getMinBuildingPreviewScaleAcrossDefinitions`, `getBuildingPreviewIndividualUniformScale` |
| `dDz4x` | Router | 1.8 KB | `BUILDING_JOURNEY_TRACE_HISTORY_LIMIT`, `getJourneyTypeVisitLabel`, `formatSeconds`, `formatTargetTimeSeconds`, `setBuildingActiveJourney`, `clearBuildingActiveJourney`, `markBuildingActiveJourneyMidDinged`, `updateBuildingActiveJourneyTimes` *(+1 more)* |
| `cCmiT` | Router | 2.4 KB | `BUILDING_OVERLAP_GAP`, `pointIsInOrientedRect`, `buildingFootprintIntersectsAxisAlignedRect`, `buildingFootprintIntersectsCircle`, `buildingFootprintContainsPoint`, `pointViolatesBuildingClearance`, `areTwoBuildingFootprintsOverlapping` |
| `hATGm` | Router | 0.3 KB | `BUILDING_PLACEMENT_BLOCKED_TOOLTIP_BACKGROUND_COLOR`, `BUILDING_PLACEMENT_SELECTED_OBJECT_COLOR`, `INVALID_FOOTPRINT_OBJECT_COLOR_MIX`, `VALID_FOOTPRINT_OBJECT_COLOR_MIX` |
| `4dyIj` | Router | 2.4 KB | `BUILDING_PLACEMENT_CANT_PLACE_ROW_MESSAGE`, `BUILDING_PLACEMENT_NO_MORE_AVAILABLE_MESSAGE`, `buildingPlacementAvailableCountMessage`, `mineRearTerrainMessage`, `buildingPlacementBlockedReasonLabel`, `fillBuildingPlacementBlockedTooltipElement` |
| `9ccnm` | Router | 1.6 KB | `BUILDING_ROOF_INNER_CONTRACTION`, `projectExtrusionToFlat`, `computeShadeFactorForExtrusion`, `lightenRoofColorPacked`, `getRoofOutlineColorPacked`, `packedRgbToCssHex`, `getExtrusionShadowPolygonsFlat` |
| `bE4CP` | Router | 1.8 KB | `BuildingCellTracker` |
| `aUbb1` | Router | 1.7 KB | `buildingDisplayName`, `roadDisplayName`, `resourceDisplayName`, `terrainDisplayName`, `terrainDisplayNameForForbiddenResidential` |
| `2ICyP` | Router | 0.3 KB | `buildingFootprintIntersectsLockedTiles` |
| `2TJe2` | Router | 2.0 KB | `BuildingHappinessFactorBubbles` |
| `jnB0a` | Router | 1.2 KB | `buildingHasGetVisitedNeed` |
| `7EBLK` | Router | 41.2 KB | `buildingPlacementResidentialDeps`, `undoLastPlayerAction`, `handleKeyDown`, `handleKeyUp`, `handleWindowBlur`, `handleMouseMove`, `handleMouseDown`, `handleClick` *(+5 more)* |
| `7pCNV` | Router | 3.3 KB | `buildingReceivesGoodsResource`, `getFairGoodsDeliveryGapSecondsForBuilding`, `getTargetGoodsDeliveryGapSecondsForBuilding`, `getGoodsDeliveryGapWindowSize`, `seedGoodsDeliveryGapHistoryOnBuildingPlacement` |
| `csV9W` | Router | 4.1 KB | `buildingSupportsActivityHistory`, `getBuildingActivityTypeLabel`, `computeActivityIntervalSatisfaction`, `clearBuildingActiveActivitiesForResident`, `beginTrackedActivitiesForJourney`, `completeInboundActivityOnArrival`, `getActiveActivityIntervalSeconds` |
| `5Maft` | Router | 6.0 KB | `buildingTypeCanFaceJunction`, `collectJunctionIdsInFrontageRange`, `isPointAcrossRoadFromFrontage`, `junctionMouthIsAcrossRoadFromFrontage`, `buildingTypeIsParkingGarage`, `MAX_MERGED_PASSING_SPAN_POINTS`, `getJunctionsAcrossRoadFromFrontage`, `laneWindowOverlapsJunctionMouth` *(+4 more)* |
| `eAKuV` | Router | 2.6 KB | `BuildingTypeTooltip` |
| `aelWA` | Router | 17.7 KB | `BuildingViewPanel`, `resourceAccess` |
| `bf4xR` | Router | 0.8 KB | `clearBuildingPlacementOverlapHighlights`, `clearDraftBuildingConflictHighlights`, `setBuildingConflictHighlightIds`, `renderBuildingPlacementOverlapHighlights` |
| `KpNvW` | Router | 3.0 KB | `clearBuildingPlacementRowFootprintCache`, `buildBuildingPlacementRow` |
| `dDLDP` | Router | 7.2 KB | `clearDraftBuildingPreview`, `clearDraftBuildingPlacementState`, `updateDraftBuildingPreview` |
| `XfMqf` | Router | 5.3 KB | `createBuildingGraphicsParts`, `applyBuildingDisplayColors`, `updateBuildingGraphics` |
| `iPSQw` | Router | 20.3 KB | `createParallelBuildingHappinessMetadataBuffers`, `ParallelBuildingHappinessMetadata`, `normalizeBuildingHappinessRecord` |
| `78RWS` | Router | 1.5 KB | `createParallelBuildingIncomingTruckMetadataBuffers`, `ParallelBuildingIncomingTruckMetadata` |
| `2FYtu` | Router | 1.1 KB | `createParallelBuildingIncomingVanMetadataBuffers`, `ParallelBuildingIncomingVanMetadata` |
| `a7vgf` | Router | 1.0 KB | `createParallelBuildingIncomingVisitorMetadataBuffers`, `ParallelBuildingIncomingVisitorMetadata` |
| `8NeIE` | Router | 1.5 KB | `darkenHexColor`, `getBuildingResourceLabelParts` |
| `e0GJL` | Router | 1.3 KB | `debugLogCommercialAccessOnBuildingSelect` |
| `gh1Od` | Router | 2.2 KB | `deleteBuildingsFromGameState` |
| `g6eZ1` | Router | 0.9 KB | `enqueueDeletedBuildingHappiness`, `restoreQueuedBuildingHappiness`, `parseDeletedBuildingHappinessQueues` |
| `gy5Fo` | Router | 5.7 KB | `FLOW_REENTRY_FADE_DECAY_SECONDS`, `FLOW_REENTRY_FADE_ON_TELEPORT`, `TRAFFIC_FLOW_INITIAL_VALUE_PERCENT`, `EARLY_METRIC_PLACEHOLDER_PERCENT`, `EARLY_METRIC_PLACEHOLDER_MIN_BUILDINGS`, `TRAFFIC_FLOW_JAM_SEGMENT_LENGTH`, `TRAFFIC_FLOW_CONGESTION_GREEN_MAX`, `getTrafficFlowJamSegmentKey` *(+10 more)* |
| `2wonA` | Router | 3.6 KB | `getAverageJourneyCycleSeconds`, `getVisitorAccessPoolForBuildingType`, `getVisitorAccessPoolForJourneyType`, `countResidentialCarsInBuildings`, `getVisitorPoolTotals`, `getFairVisitorGapSecondsForBuilding`, `getAccessTargetGapMultiplier`, `getVisitorAccessTargetGapMultiplier` *(+4 more)* |
| `buQW4` | Router | 1.2 KB | `getBuildingAwaitingFirstTripVizState`, `clearAwaitingFirstTripAfterJourneyGrace`, `getResidentsAwaitingFirstTripCount` |
| `fFJcz` | Router | 0.8 KB | `getBuildingCarCountSpec`, `isProductionVehicleCarCountSpec`, `getResidentCarCountForResidentialBuildingType`, `getTotalVehicleCountForBuildingType` |
| `arlJO` | Router | 2.4 KB | `getBuildingFootprintTerrainSamplePoints`, `getBuildingFootprintLaneProximitySamplePoints`, `buildingFootprintIntersectsTerrainObstacles`, `buildingMineRearInTerrain`, `buildingSatisfiesRequiredTerrain`, `buildingIntersectsForbiddenTerrain` |
| `k7FBV` | Router | 0.6 KB | `getBuildingFootprintWorldCorners`, `projectBuildingCoordinate` |
| `lJs6h` | Router | 2.6 KB | `getBuildingIdsWithFrontageChoppedByDraft`, `getJunctionIdsWithFrontageChoppedByDraft` |
| `iWaKu` | Router | 1.7 KB | `getBuildingIdsWithFrontageRemovedByAction` |
| `2OGVI` | Router | 10.1 KB | `getBuildingParkingSpaceRunGraphics` |
| `k3gT8` | Router | 1.2 KB | `getBuildingSelectionWorldBounds`, `getCarSelectionWorldBounds`, `getIntersectionSelectionWorldBounds`, `createIntersectionSelectionGraphic` |
| `9B6RX` | Router | 2.0 KB | `getBuildingTargetRepair`, `applyBuildingTargetRepair`, `buildingCachedAccessPointsAreDangling` |
| `jgEEo` | Router | 1.1 KB | `getBuildingToolbarPlacementRows`, `getUnlockedBuildingsPlacementCounts`, `areAllUnlockedBuildingsPlaced`, `getRemainingBuildingsAllowedForPlacement` |
| `7fuAh` | Router | 0.6 KB | `getCarParkingCapacityForBuildingDefinition`, `getAvailableIncomingVisitorCapacity` |
| `iPOHp` | Router | 6.5 KB | `getDefaultBuildingPreviewShadowColor`, `prebakeAllBuildingPreviewIcons`, `BuildingPreview` |
| `ammN7` | Router | 0.6 KB | `getDraftRoadBuildingObstacleIds` |
| `d3foG` | Router | 10.1 KB | `getExistingBuildingsOverlappingFootprint`, `buildFootprintAtAnchor`, `findNearestBuildingPlacementAnchor`, `resolveFootprintAtAnchor`, `applyMouseReachToFootprintLookup`, `findNearestBuildingFootprint` |
| `5JbRC` | Router | 3.0 KB | `getHappinessOverlayLegendMeters`, `GENERIC_RESOURCE_ACCESS_OVERLAY_ICON_COLOR`, `getApplicableHappinessMeters`, `getHappinessValueForFactor`, `getLowestResourceAccessHappinessCurrent`, `getLowestHappinessFactorId`, `getOverallHappinessForBuilding` |
| `bRLNG` | Router | 2.6 KB | `getMineMountainBoundaryStrokeColor`, `addBuildingExtrusion` |
| `d1gNk` | Router | 23.3 KB | `getParkingGarageBuildingsWithStaleEntranceCrossables`, `getParkingGarageBuildingsWithWrappedPassingPaths`, `getParkingGarageBuildingsWithStaleJunctionMerge`, `snapshotJunctionMergedGarageGroups`, `getJunctionMergedGarageBuildingsWithChangedJunction`, `collectParkingGarageBuildingsToRedoForFrontageGlueSpans`, `rebuildParkingGarageCrossables` |
| `3rH81` | Router | 1.2 KB | `getParkingGarageCrossableLockId`, `getCrossableLockEntity`, `isIntersectionCrossableId`, `findPassingPathSourceLaneSectionId` |
| `a3oY4` | Router | 3.9 KB | `getResidentCarCountForPackBuildings`, `SCENARIOS` |
| `2cbpn` | Router | 1.1 KB | `getSatisfactionWeightForBuildingType`, `getSatisfactionWeightForPackNumber` |
| `8l5qC` | Router | 1.0 KB | `getSelectedResidentCarId`, `deselectPurgedResidentCar`, `clearBuildingWorldSelection`, `clearWorldSelection` |
| `aigC5` | Router | 5.5 KB | `getTileUnlocksForPack`, `getStartingBonusTileUnlocks`, `updateCumulativeBuildingCount`, `shouldUseEarlyMetricPlaceholders`, `getMaxUnlockedSatisfactionWeightForSaveState`, `getSatisfactionFractionForSaveState`, `getSatisfactionRequiredForSaveState`, `getDevelopmentPackUnlockRequirementLabels` *(+4 more)* |
| `5qjWv` | Router | 0.6 KB | `getTruckCapacityForBuildingDefinition`, `getIncomingTruckCapacityForBuildingDefinition`, `getAvailableIncomingTruckCapacity`, `tryReserveIncomingTruckCapacity` |
| `1gskn` | Router | 1.7 KB | `GRID_TOO_NARROW_TOOLTIP`, `INTERSECTION_PLACEMENT_CLICK_JUNCTION_TOOLTIP`, `TRAFFIC_LIGHTS_IN_FRONT_OF_BUILDING_TOOLTIP`, `KEEP_CLEAR_HOVER_JUNCTION_TOOLTIP`, `roadPlacementBlockedReasonLabel`, `cannotConstructBlockedReasonLabel` |
| `8dolj` | Router | 1.1 KB | `HAPPINESS_BUBBLE_OUTLINE_COLOR`, `HAPPINESS_BUBBLE_OUTLINE_COLOR_HEX`, `setHappinessBubbleFillColor`, `BUILDING_SELECTION_HAPPINESS_FACTOR_OUTER_DIAMETER_PX`, `BUILDING_SELECTION_HAPPINESS_FACTOR_OUTLINE_WIDTH_PX`, `BUILDING_SELECTION_HAPPINESS_FACTOR_ICON_FIT_RATIO`, `BUILDING_SELECTION_HAPPINESS_FACTOR_RIM_DOT_DIAMETER_PX`, `HAPPINESS_FACE_EYE_RADIUS_PX` *(+8 more)* |
| `dyZPp` | Router | 0.6 KB | `INCOMING_CAPACITY_IN_FLIGHT_MULTIPLIER`, `getVanCapacityForBuildingDefinition`, `getIncomingVanCapacityForBuildingDefinition`, `getAvailableIncomingVanCapacity`, `tryReserveIncomingVanCapacity` |
| `10rb3` | Router | 0.1 KB | `isFootprintValid` |
| `jwrek` | Router | 1.3 KB | `LaneExitCase`, `CLEANSWITCH_HISTORY_MAX`, `TARGET_HARD_LOCK_COUNT`, `TARGET_PATH_LENGTH`, `JUNCTION_EMERGE_THRESHOLD`, `POINTS_AHEAD_TO_CHECK`, `PARKING_SPEED_MULTIPLIER`, `MAXIMUM_POSSIBLE_CAR_MAX_SPEED` *(+4 more)* |
| `23yKB` | Router | 6.4 KB | `LOCK_RADIUS`, `KEEP_CLEAR_EXIT_OFFSET_POINTS`, `HARD_LOCK_LEVEL`, `LOCK_NORM_DISTANCE`, `CLEANSWITCH_HARD_COLLISION_NORM_DISTANCE`, `HARD_LOCK_IGNORE_BEHIND_PARALLEL`, `JUNCTION_PROMOTE_HARD_COLLISION_LOCK_RADIUS_FACTOR`, `JUNCTION_PROMOTE_HARD_COLLISION_NORM_DISTANCE_FACTOR` *(+91 more)* |
| `zDrFY` | Router | 1.5 KB | `mergeLaneOverlapRanges`, `getBuildingFootprintLaneTooCloseRanges`, `buildingFootprintTooCloseToExistingLanes` |
| `hBiFw` | Router | 5.5 KB | `midpointMinMouthOverlapsBuilding`, `getMidpointMinMouthOverlappingBuildingIds`, `getDraftJunctionBuildingOverlapIds` |
| `5x7Vi` | Router | 0.4 KB | `MINIMUM_POLLUTION_BY_OUTPUT`, `updatePollutionFromBuildings` |
| `2R9yh` | Router | 24.6 KB | `orKeepClearHalves`, `smearKeepClearAcrossMembers`, `settleKeepClearOnLeader`, `snapshotGarageKeepClearByMemberId`, `applySnapshottedGarageKeepClear`, `getGarageGroupMembers`, `getJunctionGroupMembers`, `toggleKeepClearTarget` *(+5 more)* |
| `clegM` | Router | 2.8 KB | `packBuildingHappiness`, `unpackBuildingHappiness` |
| `4Rbhd` | Router | 11.9 KB | `packLaneSections`, `unpackLaneSections`, `packJunctions`, `unpackJunctions`, `packIntersections`, `unpackIntersections`, `packParkingGarageCrossables`, `unpackParkingGarageCrossables` |
| `l0mH5` | Router | 3.3 KB | `PARALLEL_BUILDING_MAX_PARKING_SPACE_LOCATORS`, `PARALLEL_BUILDING_MAX_BUILDINGS`, `createParallelBuildingMetadataBuffers`, `ParallelBuildingMetadata` |
| `803W5` | Router | 16.8 KB | `PARKING_SPACE_SETBACK`, `roadRunsLeftToRightAlongFront`, `getResolvedParkingGarageEntranceX`, `getResolvedParkingGarageExitX`, `getParkingSpacePosition`, `getExitParkingSpaceNodes`, `getParkingSpacePathAccessInfo`, `getParkingSpacePathAccessInfoForBuilding` *(+18 more)* |
| `M01Xw` | Router | 0.3 KB | `PARKING_SPACES_PER_BUILDING`, `getParkingSpaceLocator`, `getBuildingIdFromParkingSpaceLocator`, `getParkingSpaceIndexFromParkingSpaceLocator` |
| `9x3ke` | Router | 0.3 KB | `pickJourneyTypeForBuilding` |
| `eqevD` | Router | 1.0 KB | `POLLUTION_RADIUS_DASH_LENGTH`, `POLLUTION_RADIUS_GAP_LENGTH`, `createPollutionRadiusPreviewGraphics`, `setBuildingPollutionRadiusSelectionGraphic` |
| `kNkm4` | Router | 7.1 KB | `RECTANGLE_DELETE_ELEVATION_FILTERS`, `RECTANGLE_DELETE_SUPPLEMENTAL_CANDIDATE_PADDING`, `expandRectByMargin`, `buildingTargetIsOnDeletedSection`, `shouldSupplementallyHighlightBuildingForRectangleDelete`, `getLaneDeleteSectionRanges`, `getRectangleDeleteSectionRanges` |
| `b0bR2` | Router | 2.7 KB | `releaseIncomingReservation`, `holdIncomingVisitorReservation`, `tryReserveIncomingGoodsSlot`, `deriveLegacyIncomingReservationBuildingId`, `rebuildIncomingCountsFromCars`, `findIncomingReservationMismatches` |
| `6whda` | Router | 8.4 KB | `respawnResidentAtHome`, `placeBuildingAtFootprint`, `restoreBuildingsAtFootprints`, `placeBuildingsFromFootprints` |
| `9M4sb` | Router | 4.1 KB | `REST_AT_HOME_MIN_SECONDS`, `REST_AT_HOME_MAX_SECONDS`, `INITIAL_REST_STAGGER_SECONDS`, `INITIAL_REST_AT_PARKING_SPACE_EARLY_MIN_SECONDS`, `INITIAL_REST_AT_PARKING_SPACE_EARLY_MAX_SECONDS`, `INITIAL_REST_AT_PARKING_SPACE_LATE_MIN_SECONDS`, `INITIAL_REST_AT_PARKING_SPACE_LATE_MAX_SECONDS`, `INITIAL_REST_AT_PARKING_SPACE_EARLY_PROBABILITY` *(+57 more)* |
| `81GOf` | Router | 0.7 KB | `ROUNDABOUT_SIZES`, `ROUNDABOUT_RADIUS_BY_SIZE`, `getRoundaboutRadius`, `ROUNDABOUT_SNAP_RANGE`, `ROUNDABOUT_STRAIGHT_LINE_PADDING`, `ROUNDABOUT_PADDING`, `ROUNDABOUT_NEARBY_ELEVATION_COLLISION_THRESHOLD`, `PLACE_ROUNDABOUT_OVERLAPS_BUILDING_TOOLTIP` *(+2 more)* |
| `cTLaq` | Router | 18.2 KB | `routingReachableLaneSpanTreePool`, `releaseAllRoutingSpanPoolObjects`, `releaseReachableLaneSpanTreesFromRoute`, `getNodeId`, `getCarRouteNodeNeighbours`, `buildingMatchesNearbyDestinationKind`, `buildingIsAcrossMapDestinationCandidate`, `findNearestNearbyDestinationsWithRoutes` *(+2 more)* |
| `dD8nW` | Boot | 0.8 KB | `SELECTED_ACCENT_COLOR_HEX_LIGHT`, `SELECTED_ACCENT_COLOR_HEX_DARK`, `DARK_MODE_BUILDING_DARKEN`, `DARK_MODE_OUTLINE_SHADE_MULTIPLIER`, `getIsDarkMode`, `getSelectedAccentColorHex`, `onIsDarkModeChange`, `setIsDarkMode` *(+3 more)* |
| `fxu6p` | Router | 0.5 KB | `selectVehicleAtBuilding`, `selectResidentCar` |
| `lBkRQ` | Router | 1.2 KB | `t`, `getLocalisationLanguage`, `subscribeLocalisationLanguage`, `buildingDisplayName`, `roadDisplayName`, `resourceDisplayName`, `terrainDisplayName`, `terrainDisplayNameForForbiddenResidential` *(+7 more)* |
| `2D2V6` | Router | 0.3 KB | `toWorkerBuilding`, `toWorkerBuildings` |
| `duUfw` | Router | 7.9 KB | `UNDO_ENABLED`, `getUndoHistory`, `clearUndoHistory`, `resolveRenamedId`, `runRecordedPlayerAction`, `recordBuildingsPlacedForUndo`, `recordBuildingsDeletedForUndo`, `coordsEqual` *(+2 more)* |
| `aZtm6` | Router | 4.0 KB | `updateBuildingHappinessValues` |
| `Ql8Cr` | Router | 2.8 KB | `updateBuildingJunctionMouthWaitPoints`, `refreshJunctionMouthWaitPointsAfterConstruction`, `frontageMayOverlapJunctions`, `buildingTypeCanFaceJunction`, `collectJunctionIdsInFrontageRange`, `isPointAcrossRoadFromFrontage` |
| `kvRvT` | Router | 2.7 KB | `useBuildingToolbarPlacementUi` |

## Roads, Lanes, Junctions & Snapping (158)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `cP57K` | Router | 0.9 KB | `actionExceedsSmallRoundaboutEntryLanes` |
| `hmoet` | Router | 1.2 KB | `addGlueToRoadLanes` |
| `9iowL` | Router | 1.2 KB | `applyRoundaboutStep`, `reconcileStagedRoundabouts`, `roundaboutsDiffer` |
| `aebgq` | Router | 1.2 KB | `applyStepsToLaneSections`, `remapLocatorThroughApproachSplits` |
| `6arkd` | Router | 0.4 KB | `applyWorldDictDelta`, `replyWithWorldSyncSnapshot` |
| `5sqN2` | Router | 1.9 KB | `assignCrossableLockIndices` |
| `3Pl2k` | Router | 1.9 KB | `assignDefaultIntersectionTargets` |
| `1CClr` | Router | 0.5 KB | `buildCrossingCrossablePath` |
| `AD9ap` | Router | 5.4 KB | `buildRoadDeletion`, `deleteRoadsForSectionRanges` |
| `63FPr` | Router | 2.7 KB | `buildRoadPlacementAngleSvg` |
| `8hD7M` | Router | 17.9 KB | `buildRoundaboutCarNetwork` |
| `eVmnQ` | Router | 3.9 KB | `buildRoundaboutDeletionSteps` |
| `iGFnR` | Router | 4.2 KB | `CarRenderSnapshot`, `startCarStutterProbe`, `isCarStutterProbeActive`, `recordCarDisplayedPosition`, `onCarsDisplayedForTick`, `onCarTickComplete` |
| `lv7Cl` | Router | 1.9 KB | `CELL_SIZE`, `LaneSectionCellTracker` |
| `5KDRv` | Router | 1.1 KB | `clearAllowedLaneEndsViz`, `replaceAllowedLaneEndsViz` |
| `6l6Hv` | Router | 34.6 KB | `clearDraftPreviewLayersAfterConfirm`, `confirmDraftRoadConstruction`, `confirmDraftConstruction`, `confirmDraftGridConstruction`, `ConstructionGraphicsError`, `setRoundaboutNetworkSync` |
| `ckIru` | Router | 0.6 KB | `clearRoundaboutDraftPreviewCache`, `getRoundaboutDraftPreviewCacheIfMouseUnchanged`, `getReusableRoundaboutDraftPreviewCache`, `setRoundaboutDraftPreviewCache` |
| `jr3rt` | Router | 8.3 KB | `collectKeepClearMemberships`, `getPathPointKeepClearMatchVia`, `collectKeepClearPathMembershipMatchDebug`, `findVisualKeepClearExitCandidate`, `classifyKeepClearExitOptions`, `keepClearExitOptionsAreClear`, `resolveKeepClearExitPoseWithDebug`, `pathMayTouchKeepClearMemberships` *(+3 more)* |
| `cudHh` | Router | 1.5 KB | `collectNearbyRoadNetworkForDebug` |
| `3jbuO` | Router | 3.6 KB | `collectRoundaboutDeletionLocators`, `applyRoundaboutDeletionAreaHighlight` |
| `dYbIg` | Router | 7.8 KB | `collectRoundaboutDraftPoints`, `getNearestRoundaboutPointIfHeadingAligned`, `appendRoundaboutExtensionSteps` |
| `2NI1f` | Router | 5.0 KB | `collectSlipRoadDeleteLocators` |
| `iJKGE` | Router | 1.0 KB | `collectWidthLocators`, `classifyKeepClearHalfAtLocator` |
| `av4Ra` | Router | 0.3 KB | `computeIntersectionCrossingBidValue` |
| `5yd7K` | Router | 9.0 KB | `computeJunctionPathSetFromConstruction`, `computeJunctionPathSet`, `computeJunctionGroupPathSet`, `buildJunctionEntityPaths`, `restoreJunctionEntityPathSet`, `clearJunctionLocksFromLanePoints`, `applyJunctionLocksToLanePoints`, `computeDefaultJunctionGroupLaneEnds` |
| `jBU5D` | Router | 0.5 KB | `computeLaneSectionStraightLineAngle`, `withLaneSectionStraightLineAngle` |
| `6VFdE` | Router | 7.4 KB | `CONGESTION_BOUNDARY_HEAP_CAPACITY`, `CONGESTION_MARK_RADIUS_POINTS`, `IGNORE_CONGESTION_TAIL_POINTS`, `CONGESTION_MARK_EXPIRY_SECONDS`, `createCongestionBoundaryBuffers`, `CongestionBoundaryMetadata`, `getAnchorLaneSectionId`, `updateBoundariesInRange` |
| `anKzx` | Router | 11.6 KB | `constructIntersection` |
| `E71eU` | Router | 34.5 KB | `createGlueAlongPath`, `createGlueAlongSplitInstructions`, `pairUpChopOffs`, `getChopOffLengthFromPair`, `createRoadGluedAlong` |
| `eUWXw` | Router | 5.0 KB | `createRoadBetweenTwoAngledEnds` |
| `1Pjot` | Router | 4.9 KB | `createRoadFromAbsoluteToGluedPoint`, `createRoadFromGluedPointToAbsolute` |
| `jgONa` | Router | 1.4 KB | `createRoadFromAngledEndOutToAbsolute`, `createRoadFromAbsoluteToAngledEndIn` |
| `admPE` | Router | 9.6 KB | `createRoadFromAngledEndOutToIntersectionCenter`, `createRoadAttachingIntersectionCenters` |
| `8j00L` | Router | 11.0 KB | `createRoadFromAngledEndOutToMidpoint`, `createRoadFromMidpointToAngledEndIn`, `createRoadFromMidpointToGluedPoint` |
| `1Qwza` | Router | 2.7 KB | `createRoadFromMidpointToMidpoint` |
| `feeGc` | Router | 1.8 KB | `createStraightRoad` |
| `lHAVa` | Router | 0.6 KB | `CROSSABLE_BID_YIELD_BACKOFF_FRAMES`, `CROSSABLE_BID_DISCOUNT_STATIONARY_SPEED_THRESHOLD`, `getCrossableBidDiscountRate`, `getEffectiveCrossableBidValue` |
| `hh89e` | Router | 2.4 KB | `CrossableLockState`, `setCrossableLockTransitionHistoryEnabled`, `CrossableLockSet` |
| `1Gexj` | Router | 0.6 KB | `CurvyRoadSvg` |
| `cbJhu` | Router | 25.2 KB | `destroyAndClear`, `clearDraftPreviewGraphics`, `updateDraftLanePreview` |
| `j3khD` | Router | 8.4 KB | `DRAFT_ROUNDABOUT_ID`, `roundaboutSpec`, `getRoundaboutGeometry`, `roundaboutOuterRadius`, `islandRadiusForSize`, `roundaboutRingExtent`, `fitRoundaboutIsland`, `mouthAxis` *(+12 more)* |
| `aIdtw` | Router | 1.9 KB | `draftChopExhaustsTrafficLightArm` |
| `8d2nv` | Router | 0.6 KB | `draftCreatesCollapsedJunction` |
| `lJzle` | Router | 2.7 KB | `draftJunctionsOverlapAdjacentOnSameLane`, `getMinMouthTargetLocatorsOnJoinLane`, `outwardJoinLaneDirection`, `getMidpointMinMouthTargetLocators`, `midpointMinMouthOverlapsAdjacentJunction` |
| `lLlA3` | Router | 0.6 KB | `draftLinksToContinuingLaneEnd` |
| `djsYe` | Router | 0.6 KB | `draftRoadIntersectsLockedTiles` |
| `fKw6i` | Router | 0.6 KB | `draftRoadIntersectsTerrainObstacles` |
| `3K72N` | Router | 0.6 KB | `draftRoadOverlapsItself` |
| `4H5EI` | Router | 0.6 KB | `drawnLaneSections` |
| `2HJSd` | Router | 2.7 KB | `ELEVATION_MARKER_SIZE_PX`, `ELEVATION_MARKER_FONT_SIZE_PX`, `ELEVATION_MARKER_BORDER_ALPHA`, `ELEVATION_ASPHALT_OVERLAY_ALPHA`, `ELEVATION_RAMP_OVERLAY_ALPHA`, `getElevationMarkerBorderPackedColor`, `getElevationMarkerFillPackedColor`, `getElevationMarkerTextPackedColor` *(+8 more)* |
| `5XvYs` | Router | 5.3 KB | `ensureLaneSectionContinuityAndGluingBidirectionality`, `dedupeLaneSectionJunctionIdLists`, `updateJunctionsOnLeftAndRight`, `updateAllLaneConnections` |
| `jPlMh` | Router | 5.7 KB | `ensureRoundaboutNetworks` |
| `busP5` | Router | 4.6 KB | `evaluateDraftRoadPlacement` |
| `eYnc0` | Router | 4.1 KB | `explainRoundaboutMouthForDebug` |
| `liTNI` | Router | 9.8 KB | `fastPlanJourney`, `fastPlanJourneyFromStartLocators`, `addAllowedLanesToFastPlanJourneyResult`, `toPlanJourneyResult` |
| `fL0UD` | Router | 1.3 KB | `findContinuousLanePath`, `getContinuousLanePathPointCount`, `findShorterContinuousLanePath` |
| `tC982` | Router | 1.8 KB | `fingerprintLaneCreationPoint`, `clearRoadDraftPreviewCache`, `getRoadDraftPreviewCacheIfMouseUnchanged`, `getReusableRoadDraftPreviewCache`, `setRoadDraftPreviewCache` |
| `aTt9r` | Router | 4.2 KB | `fingerprintValue`, `fingerprintLaneSection` |
| `lBT7r` | Router | 5.2 KB | `flareAroundOpenIsland`, `createSpiralRoundaboutSurfaceParts` |
| `7eFwo` | Router | 2.7 KB | `formatReachableLaneSpanTreeAsText`, `ReachableLaneSpanTreePool` |
| `kUv67` | Router | 1.9 KB | `FreePoolIndexHeap`, `ReachableLaneSpanPool` |
| `3Pn9L` | Router | 1.1 KB | `generateLanePathSVGPolygon`, `generateDashedLanePathSVGPolygons` |
| `gzoNO` | Router | 0.4 KB | `generatePathBetweenLanePoints` |
| `cC9cU` | Router | 2.7 KB | `generateSourceLaneColorMap`, `addIntersectionLaneConnection`, `createIntersectionConnectionCurvePointsWithConnectDirectedPoints`, `createIntersectionConnectionCurvePointsWithArcToAbsolute`, `removeIntersectionLaneConnection`, `removeAllTargetLanesForSourceLane` |
| `bYzTJ` | Router | 3.1 KB | `getAbsoluteToMidpointApproachAngleDegrees`, `getMidpointToMidpointApproachAngleDegrees`, `getDraftConstructionAngleDegrees`, `getDraftConstructionAngleRad`, `getDraftConstructionAngleTooltipDegrees` |
| `ifbtT` | Router | 2.2 KB | `getAffectedJunctionIdsForDeletionRange` |
| `lll1a` | Router | 6.9 KB | `getAllowedSubsection`, `getAllowedSubsectionForMovement`, `getAllowedSubsectionForLaneSwitch`, `getLaneSwitchHorizonForCarAt`, `findAllowedForLaneSwitchWithinHorizon`, `getLaneSwitchAllowedRemainingWithinHorizon`, `getAllowedLaneSubsectionsToReachNode` |
| `2K2g6` | Router | 1.2 KB | `getCachedSpiralRoundaboutGeometry`, `seedCachedSpiralRoundaboutGeometry` |
| `dmqy8` | Router | 0.8 KB | `getCrossableIdsWithChangedLockLayout` |
| `8GfQx` | Router | 20.1 KB | `getCurrentSaveName`, `getSessionLoadedAt`, `getSavedSinceLoad`, `setCurrentSaveName`, `setActiveGameStateForSaving`, `setAutosaveRequestHandler`, `shouldHoldErasedStationaryCars`, `onErasedStationaryCarHeld` *(+13 more)* |
| `hzA1T` | Router | 1.6 KB | `getEmergeFromLocationLeftTurnLanePoint`, `getEmergeFromLocationRightTurnLanePoint`, `getEnterJunctionTurnOptions` |
| `31PfE` | Router | 3.1 KB | `getGluedLaneSpan`, `isWidthChangeBoundaryEndpoint` |
| `dQYd5` | Router | 0.7 KB | `getGluedSpanKey`, `buildRoadEndFromOpenLocator` |
| `aYVZj` | Router | 32.3 KB | `getIntersectionCenterFromRoadEnds`, `LaneCreationPointAllowedStatus`, `getSideGluedToLocatorOn`, `getLaneCreationPointCandidates`, `getLastSecondLaneCreationPointSelectionDebug`, `getNearestLaneCreationPoint` |
| `2fsKO` | Router | 1.8 KB | `getIntersectionDeletionPlansForDeletionRange`, `getRoadEndsForIntersectionDeletionHighlight` |
| `1V65Q` | Router | 1.0 KB | `getIntersectionShapeSVGPolygon` |
| `jcMbY` | Router | 2.1 KB | `getJunctionIdsOrphanedByDraftChop` |
| `hqLk9` | Router | 0.3 KB | `getLaneConnectorArrowheadTriangle` |
| `gm1Xv` | Router | 19.4 KB | `getLaneGraphicsLayerGroupForJunctionIntersectionGraphics`, `getMinElevationForJunctionLaneEnds`, `getIntersectionShape`, `getMinElevationForIntersectionRoadEnds`, `addTrafficFlowOverlayIntersectionAndJunctionGraphics`, `GIVE_WAY_LINE_PATH_WIDTH`, `createDashedGiveWayLineGraphics`, `updateCrossablePathVisualization` *(+6 more)* |
| `3mIu6` | Router | 1.0 KB | `getLanePointChunks`, `minDistSqBoxBox`, `maxDistSqBoxBox`, `minDistSqPointBox` |
| `wuuZ1` | Router | 3.9 KB | `getLaneSectionFromPatch`, `collectLaneSectionLinkTargets`, `createLaneSectionsPatchView`, `applySplitInstructionToPatch`, `clearDanglingContinuityOnPatch` |
| `9rszH` | Router | 3.8 KB | `getLatestDraftRoundaboutWidening`, `getDraftRoundaboutProblem`, `explainDraftRoundaboutProblem` |
| `3iXhX` | Router | 0.9 KB | `getLeftGluedLanePoint`, `getRightGluedLanePoint`, `getOppositeDirectionGluedLanePoint`, `getLeftOppositeDirectionGluedLanePoint`, `getRightOppositeDirectionGluedLanePoint` |
| `iyt7w` | Router | 12.3 KB | `getLengthToChopOffForIntersectionUpdate`, `getLengthToChopOffForIntersectionWithNewApproach` |
| `jCSUw` | Router | 11.9 KB | `getMinReachablePointIndexForLaneSection`, `invalidateNodeExpansionCache`, `getCachedNodeExpansion`, `getCachedLaneTravelTokensFromStart` |
| `kQ8U9` | Router | 3.8 KB | `getNearbyStraightLineSnapAngles`, `snapAbsolutePointToStraightArcExitTangentLines`, `snapPlacementPointFromRoadExitAnchor`, `snapPlacementPointFromAnchor`, `getNearbyStraightLineSnapKind`, `getNearbyStraightLineSnapKindRelativeToExit` |
| `dYJZ3` | Router | 0.5 KB | `getNearestLanePoint` |
| `3Q2Gu` | Router | 1.6 KB | `getNearestLanePointLocators`, `getNearestLanePointLocator` |
| `ctjqx` | Router | 12.7 KB | `getNextIntervalForCar`, `collectProbeDebugForCar`, `runLaneSwitchingPeriodicCheck` |
| `lfPn9` | Router | 3.3 KB | `getOverlappingJunctionsFromPoint`, `getJunctionFrontContinuousPath`, `junctionFrontPathsShareContinuousLanePoints`, `getOverlappingJunctionsFromJunction` |
| `94d9b` | Router | 5.0 KB | `getPathComponentsForCurvyRoadPlacement`, `createArcToAbsolute` |
| `8lnVn` | Router | 8.0 KB | `getPlaceRoundaboutResultForSize`, `evaluatePlaceRoundaboutDraftPlacement`, `getPlaceRoundaboutDraftCost` |
| `h0N8S` | Router | 6.7 KB | `getRoadConstructionAction` |
| `hkRbw` | Router | 0.7 KB | `getRoadConstructionActionWithPlacement` |
| `bL4TX` | Router | 2.4 KB | `getRoadMidpointAndContinuationLanesAtStartPoint`, `getRoadMidpointAndContinuationLanesAtEndPoint` |
| `9F4Ss` | Router | 1.9 KB | `getSnappedRoundaboutCenter` |
| `9amDM` | Router | 3.3 KB | `getSplitStepsForGluedPointIfNotAtLaneSectionEnd`, `getSplitStepsForGluedPointAfterSplits`, `getSplitHostLaneSectionIdsForGluedPoint`, `applyBackEndOnlyGlueForGluedPoint`, `applyFrontEndOnlyGlueForGluedPoint` |
| `dDYxV` | Router | 0.6 KB | `getWorkingOffsetsForRoadEndSnap` |
| `cJPTI` | Router | 13.7 KB | `IntersectionSVG` |
| `6zlnf` | Router | 9.6 KB | `IntersectionToolbar` |
| `5Zygf` | Router | 11.4 KB | `isChainOpenTipLocator`, `isTraditionalOpenTipLocator`, `getOpenTipRoadEndLocators`, `calculateDirectionAndNormalFromAngle`, `getLaneCreationPointGluedToLaneOnLeft`, `WORLD_AXIS_SNAP_ANGLES_RAD`, `buildAbsoluteRoadEndHeadingSnapAnglesRad`, `filterAbsoluteHeadingsForSkipContinueStraight` *(+10 more)* |
| `kSknl` | Router | 8.2 KB | `isErrorReportingActive`, `setErrorReportSnapshotProvider`, `setGraphicsDiagnostics`, `clearGraphicsDiagnostics`, `configureErrorReporting`, `reportCaughtError`, `reportWebglContextLost`, `reportErasedStationaryCars` *(+6 more)* |
| `ikkbH` | Router | 0.5 KB | `isLaneCreationPointLive` |
| `i0UKB` | Router | 0.5 KB | `isLocatorOnRoundaboutMouth` |
| `dMMfs` | Router | 0.4 KB | `isRampTooShort`, `constructionActionHasTooShortRamp` |
| `eCHKk` | Router | 2.0 KB | `isRoadCreationPointDifferent` |
| `j6EQI` | Router | 1.4 KB | `isSingleLaneRoadPlacementActive`, `updateRoadPlacementMergePreview` |
| `d1yR4` | Router | 3.3 KB | `LANE_POINT_HEAP_SIZE`, `LANE_SECTION_INDEX_SIZE`, `createParallelLanePointMetadataBuffers`, `ParallelLanePointMetadata` |
| `bTgKI` | Router | 7.3 KB | `LANE_POINT_SPACING`, `LANE_WIDTH`, `GIVE_WAY_SETBACK`, `TRAFFIC_LIGHT_CIRCLE_OFFSET`, `SIDEWALK_WIDTH`, `HIGH_LEVEL_MAP_LANE_WIDTH`, `HIGH_LEVEL_MAP_SIDEWALK_WIDTH`, `CANT_CREATE_JUNCTION_WHY` *(+29 more)* |
| `a6ieJ` | Router | 4.1 KB | `LanePoints`, `reviveLaneSectionPoints`, `withPackedLanePoints` |
| `5XnkY` | Router | 12.3 KB | `laneSectionsListToById`, `prepareMidpointChordJunctionDraftsAndModifiedSteps`, `createJunctionsAtEnds`, `createJunctionAtEndOfRoad`, `createJunctionAtStartOfRoad`, `resolveJunctionAtOneEnd`, `resolveJunctionAtEnds` |
| `7gBjF` | Router | 0.1 KB | `LaneSwitchDecision` |
| `jsbOX` | Router | 2.2 KB | `logLaneCreationDebugDump` |
| `d6t2p` | Router | 0.4 KB | `materializeAllowedLaneSubsectionsOnRoute` |
| `ah0JP` | Router | 13.3 KB | `MAX_CHOP`, `takeLastRejection`, `wrapAngle`, `mapIndex`, `near`, `getThroughChain`, `getChainSectionAt`, `orderRoadEnd` *(+5 more)* |
| `6ztRR` | Router | 5.2 KB | `MAX_LANE_SECTIONS_FOR_TOKENS`, `MAX_LANE_TOKEN_BUCKETS`, `MAX_JUNCTIONS_FOR_TOKENS`, `MAX_INTERSECTIONS_FOR_TOKENS`, `MAX_ROAD_ENDS_FOR_TOKENS`, `LANE_TOKEN_POINT_INTERVAL`, `JUNCTION_VARIANT_IL`, `JUNCTION_VARIANT_IR` *(+17 more)* |
| `gzrFO` | Router | 4.7 KB | `MAX_SNAPPED_END_TIP_TRIM_POINTS`, `getSnappedEndTipTrimChainPoints`, `remapMidpointThroughTipTrimSteps`, `tryCreateWithSnappedEndTipTrim` |
| `CRTJF` | Router | 32.7 KB | `maxLanePointElevation`, `minLanePointElevation`, `LaneGraphicsLayerGroup`, `MERGE_SEGMENT_LENGTH`, `LANE_DIVIDER_LINE_WIDTH`, `ASPHALT_AND_SIDEWALK_DRAW_INSET_PIXELS`, `ASPHALT_COLOR`, `ASPHALT_COLOR_HEX` *(+39 more)* |
| `fa9ZT` | Router | 15.4 KB | `MIN_CONNECTOR_RUN`, `CUT_RADIUS_STEP`, `MAX_CUT_ATTEMPTS`, `collectDeletion`, `buildConnector`, `connectorsClash`, `getSpiralRoundaboutPlacement`, `spiralRoundaboutClashesWithRoads` *(+2 more)* |
| `j5TIF` | Router | 2.2 KB | `MIN_SPEED_LEVEL_2_LOCK_COUNT`, `MAX_SPEED_LEVEL_2_LOCK_COUNT`, `PHASE1_TARGET_RATIO_CAR`, `PHASE1_TIME_SECONDS_CAR`, `PHASE1_TARGET_RATIO_VAN`, `PHASE1_TIME_SECONDS_VAN`, `PHASE1_TARGET_RATIO_TRUCK`, `PHASE1_TIME_SECONDS_TRUCK` *(+2 more)* |
| `8w78C` | Router | 3.1 KB | `MINIMUM_TURNING_APPROACH_ANGLE`, `createRoadFromAbsoluteToMidpoint`, `createRoadFromMidpointToAbsolute` |
| `lkDTB` | Router | 1.1 KB | `packLanePoints`, `unpackLanePoints` |
| `h1hAQ` | Router | 19.1 KB | `PARALLEL_CROSSABLE_MAX_CROSSABLES`, `PARALLEL_CROSSABLE_MAX_TOTAL_LOCK_SLOTS`, `PARALLEL_CROSSABLE_BID_HEAP_CAPACITY`, `createParallelCrossableLockMetadataBuffers`, `ParallelCrossableLockMetadata` |
| `5TAGW` | Router | 14.1 KB | `PARALLEL_INTERSECTION_MAX_INTERSECTIONS`, `PARALLEL_INTERSECTION_LINKED_LIST_CAPACITY`, `createParallelIntersectionMetadataBuffers`, `ParallelIntersectionMetadata` |
| `3cout` | Router | 13.6 KB | `planForRoad`, `resolveRoundaboutStartAttachment`, `roundaboutStartFingerprint`, `isRoundaboutAttachmentPoint`, `getRoundaboutAttachmentPointUnderCursor`, `createRoadAttachingRoundabout` |
| `9Y361` | Router | 1.6 KB | `planLanePreciseDeletion` |
| `3KOJY` | Router | 1.9 KB | `PROTECTED_TURN_CLEARANCE`, `PROTECTED_TURN_MAX_EXTRA_CHOP_POINTS`, `isProtectedTurnChopDisabled`, `noteProtectedTurnChopApplied`, `resetProtectedTurnChopApplied`, `wasProtectedTurnChopApplied`, `withProtectedTurnChopDisabled`, `getProtectedTurnForRoadEnd` *(+2 more)* |
| `aFL2A` | Router | 1.3 KB | `publishLaneTokenCongestion` |
| `2JzdD` | Router | 4.0 KB | `reassignJunctionGroupAfterMemberRemoval`, `removeJunctionsWithMissingLanePoints`, `repairJunctionGroups`, `rebuildJunctionsWithWrappedPassingPaths` |
| `1Pv9c` | Router | 5.5 KB | `RECTANGLE_DELETE_OVERLAY_COLOR`, `RECTANGLE_DELETE_OVERLAY_ALPHA`, `getAreaDeleteJunctionOptions`, `finalizeDeletionAreaHighlight`, `applyDeletionAreaHighlight`, `clearDeletionAreaHighlight`, `resetAreaDeleteInteraction` |
| `5ZcMV` | Router | 5.4 KB | `refitMouthRadii`, `buildRoundaboutRefit` |
| `9AxAU` | Router | 1.9 KB | `registerRoadDebugConsoleCommands` |
| `hC3Yz` | Router | 4.7 KB | `relockRoundaboutZones`, `updateIntersectionConnectionPaths`, `removeLaneSectionIdFromAllIntersections` |
| `gwcpd` | Router | 0.6 KB | `remapCrossablePathSet` |
| `edpNt` | Router | 1.6 KB | `ROAD_PLACEMENT_DISALLOWED_COLOR`, `clearRoadPlacementOverlapHighlights`, `renderExistingLaneOverlapHighlights`, `renderRoadPlacementOverlapHighlights` |
| `loUBv` | Router | 2.7 KB | `ROAD_TOOLBAR_GRAPHIC_ROTATION_DEGREES`, `prebakeAllRoadButtonIcons`, `RoadButtonGraphic` |
| `9GSC6` | Router | 44.5 KB | `RoadsToolbar` |
| `dOmrx` | Router | 7.5 KB | `ROUNDABOUT_MAP_GRAPHICS_LABEL`, `getRoundaboutIslandColor`, `syncRoundaboutGraphics`, `setRoundaboutsHiddenForPreview`, `clearRoundaboutGraphics`, `setRoundaboutDeleteHighlight` |
| `idH0H` | Router | 11.0 KB | `setJourneyTokenMetadata`, `setJourneyTokenAdjacency`, `getJourneyTokenSeconds`, `sumLaneTravelCostBetweenLocators`, `collectLaneTravelTokensBetweenLocators`, `getJourneyTokensForTransition`, `getJourneyTransitionCostSeconds`, `NO_TOKEN_ID` *(+4 more)* |
| `I3A06` | Router | 2.5 KB | `SHORT_GLUE_STREAK_WARNING_TOOLTIP_TEXT`, `isNearShortGlueStreakWarning`, `updateShortGlueStreakWarnings` |
| `dcoVe` | Router | 0.5 KB | `shouldLaneShowAmber`, `canSourceLaneProceedThroughIntersection` |
| `881G1` | Router | 3.2 KB | `smoothstepElevation`, `generatePointsAlongPath`, `generateRoadLaneSectionsAlongPath` |
| `dyInH` | Router | 1.3 KB | `snapAbsolutePointFromMidpointForRoadPlacement` |
| `bmPnh` | Router | 25.6 KB | `SPIRAL_ROUNDABOUT_ISLAND_RADIUS`, `SPIRAL_ROUNDABOUT_MAX_ISLAND_RADIUS`, `SPIRAL_ROUNDABOUT_ISLAND_RADIUS_STEP`, `SPIRAL_ROUNDABOUT_MAX_LANES`, `spiralRoundaboutSizeForLaneCount`, `buildSpiralRoundaboutGeometry`, `entry`, `exit` |
| `kYLtD` | Router | 9.2 KB | `SPIRAL_ROUNDABOUT_TOOL_ENABLED`, `SPIRAL_ROUNDABOUT_LANE_COUNTS`, `clearSpiralRoundaboutPreviewIfInactive`, `updateRoundaboutAttachPreview`, `updateSpiralRoundaboutPlacementPreview`, `confirmSpiralRoundaboutPlacement` |
| `f0F8e` | Router | 2.8 KB | `splitRoad` |
| `fLAPr` | Router | 0.4 KB | `StraightRoadSvg` |
| `9A0dx` | Router | 0.4 KB | `tickLaneSwitchPressure` |
| `6182t` | Router | 2.4 KB | `toggleRoundaboutZoneViz`, `refreshRoundaboutZoneVizIfEnabled` |
| `b1BxF` | Router | 4.1 KB | `TRAFFIC_FLOW_OVERLAY_TARGET_ZOOM`, `clearTrafficFlowOverlayGraphics`, `rebuildTrafficFlowOverlayGraphics`, `syncTrafficFlowOverlayRoadColors`, `stepTrafficFlowOverlayZoomAnimation` |
| `gSON2` | Router | 21.4 KB | `tryEarlyGlueAlongRecovery`, `tryPromoteEndOnlyGlueToGlueAlong` |
| `lFQmP` | Router | 13.9 KB | `tryJunctionGroupRotate` |
| `4w60I` | Router | 14.0 KB | `tryRenderExtantJunctionCombinePreview`, `createGraphicsFromConstructionAction`, `renderPreviewFromGraphicsUpdateSteps`, `applyGraphicsUpdateSteps` |
| `3oP3J` | Router | 10.2 KB | `UI_HIGHLIGHT_COLOR_HEX`, `DELETE_INDICATOR_COLOR_HEX`, `createDeleteIndicator`, `LANE_EXTENSION_ARROW_START_OFFSET`, `createLaneExtensionArrow`, `createHoverLaneDirectionArrowPool`, `updateHoverLaneDirectionArrows`, `updateLaneStartExtensionArrows` *(+1 more)* |
| `c5qGK` | Router | 4.1 KB | `UNDO_LANE_LINK_KEYS`, `clonePlain`, `plainEqual`, `captureLaneSectionLinks`, `applyUndoLaneSectionLinks`, `captureJunctionFields`, `captureIntersectionFields`, `junctionFromUndoFields` *(+8 more)* |
| `5pxKp` | Router | 4.3 KB | `updateLaneTokenFrontage` |
| `bdPU4` | Router | 2.8 KB | `updateRoundaboutDeletionHighlight`, `clearRoundaboutDeletionHighlight`, `getHighlightedRoundaboutIds`, `getHighlightedRoundaboutRefund`, `deleteRoundabouts` |
| `6HkUs` | Router | 2.3 KB | `walkForwardAndBackwardFromTargetWithUpdatedLaneEndReferences`, `getLengthToChopOffForJunctionUpdate` |

## Traffic, Vehicles & Pathfinding (70)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `5wDcH` | Router | 0.6 KB | `addPeriodicCheckMarker`, `clearPeriodicCheckMarkersForCar`, `clearAllPeriodicCheckMarkers` |
| `av77f` | Router | 0.4 KB | `allocateResidentIdOrWarn` |
| `fldJX` | Router | 2.0 KB | `bindPathfindingPorts`, `bumpPathfindingWorldGeneration`, `getPathfindingWorldGeneration`, `assignPathfindingWorkerIndex`, `carIsWaitingForPathfinding`, `requestPickDest`, `requestPlanJourney`, `clearPathfindingWait` *(+3 more)* |
| `84pTe` | Router | 1.2 KB | `CAR_COLOR_COUNT`, `CAR_COLOR_CHROMA`, `generateEqualLightnessOklchHex`, `generateEqualLightnessOklchPackedColor`, `CAR_COLORS`, `regenerateCarColorsForVisualTheme` |
| `jtFIs` | Router | 0.2 KB | `CAR_WORKER_COUNT`, `PATHFINDING_WORKER_COUNT`, `HAPPINESS_WORKER_COUNT` |
| `9ppyn` | Router | 13.4 KB | `clearCarSpriteCaches`, `generateAllCarSprites`, `regenerateCarSpritesForVisualTheme`, `createCarParticleLevels`, `attachResidentCarGraphics`, `registerCarVehicleType`, `getCarRenderPositions`, `syncCarGraphicsFromMetadata` *(+1 more)* |
| `eEMSx` | Router | 0.3 KB | `clearCongestionDebugViz` |
| `h2fzj` | Router | 15.2 KB | `clearNearbyOverlayRouteGraphics`, `syncNearbyOverlayRouteGraphics`, `buildNearbyOverlayRoutePath`, `drawSolidNearbyStyleRouteArrow`, `updateNearbyOverlayDestinationsIfApplicable` |
| `fOuq0` | Router | 1.9 KB | `clearSelectedJourneyRouteGraphic`, `refreshSelectedJourneyRouteGraphicForVisualTheme`, `setSelectedJourneyPathPreview`, `syncSelectedJourneyRouteOverlay` |
| `dARG3` | Router | 4.3 KB | `compactJourneyTraceForSave`, `sanitizeJourneyTrace`, `createEmptyJourneyTrace`, `cloneJourneyTrace`, `isJourneyActive`, `startNewJourney`, `closeOutLeg`, `startReturnLeg` *(+14 more)* |
| `bQ34n` | Router | 1.1 KB | `compactRouteNodesForSave`, `expandRouteNodesFromSave` |
| `2FxNM` | Router | 5.1 KB | `createInitialTutorialState`, `dismissMineTutorial`, `finishMineTutorialDoneAnimation`, `dismissFisheryTutorial`, `finishFisheryTutorialDoneAnimation`, `dismissTileUnlockTutorial`, `finishTileUnlockTutorialDoneAnimation`, `notifyTutorialEvent` *(+4 more)* |
| `8Cnjy` | Router | 4.8 KB | `createResidentCar` |
| `cSNtN` | Router | 2.0 KB | `creditPendingJourneyTimeBudgetIfAny`, `stashPendingJourneyTimeBudget`, `createInitialJourneyTimeBudgetFields`, `pickJourneyTypeByLowestTimeSpent` |
| `8Cwgl` | Router | 0.5 KB | `depositHighwayNoiseFromCar` |
| `kLrol` | Router | 0.3 KB | `depositStreetNoiseFromCar` |
| `b1fT3` | Router | 0.3 KB | `depositTrafficJamNoiseFromCar` |
| `eItav` | Router | 3.2 KB | `DevelopmentPackUnlockDialog` |
| `9colC` | Router | 0.7 KB | `DIFFICULTY_MODES`, `DEFAULT_DIFFICULTY_MODE`, `shouldUnlockWholeMap`, `parseDifficultyMode`, `hasUnlimitedMoney`, `getUnlockMetricThresholdPercent`, `scaleBudgetForDifficulty` |
| `d5YNy` | Router | 1.1 KB | `dropResidentsWithOutOfRangeIds` |
| `5XZCn` | Router | 3.0 KB | `dumpAllPartitionCarsForSave`, `restorePartitionCarsCyclically`, `registerCarWorkerRoundTripCommand` |
| `7VBKL` | Router | 0.7 KB | `FULL_POLLUTION_FROM_CAR_DURATION_SECONDS`, `CAR_GOBBLE_POLLUTION_AMOUNT`, `getVehicleNoiseMultiplier`, `POLLUTION_GRID_MOMENTUM`, `POLLUTION_RADIUS_PREVIEW_DROPOFF`, `CAR_NOISE_GRID_MOMENTUM`, `pollutionOverlayRenderConfig`, `carNoiseOverlayRenderConfig` |
| `iIDie` | Router | 0.7 KB | `getAmbientNoiseCellSize`, `STREET_NOISE_SPEED_FRACTION_THRESHOLD`, `STREET_NOISE_FILL_SECONDS`, `HIGHWAY_NOISE_FILL_SECONDS`, `TRAFFIC_JAM_NOISE_FILL_SECONDS`, `STREET_NOISE_OVERLAY_BLUE`, `HIGHWAY_NOISE_OVERLAY_ORANGE`, `TRAFFIC_JAM_NOISE_OVERLAY_RED` |
| `idtaX` | Router | 0.7 KB | `getInitialCameraForUnlockedTiles`, `getUnlockModeCameraTarget` |
| `gAdcl` | Router | 1.6 KB | `getInnerOuterRoofPolygonsFlat` |
| `4rdeQ` | Router | 0.5 KB | `getSimDeltaMS`, `shouldStartTickEarly`, `getEarlyTickSimDeltaMS`, `getCatchUpDiffusionTicks`, `setSimSpeed` |
| `cju0X` | Router | 2.4 KB | `getUnlockModeClearTiles`, `getUnlockableAdjacentTiles`, `redrawLockedTilesOverlay`, `redrawUnlockModeTilesOverlay`, `createLockedTilesOverlay`, `createUnlockModeTilesOverlay` |
| `fAZPc` | Router | 7.6 KB | `gobblePlanStep`, `applyLeaveHomePickDestResult`, `applyTravelToPlanResult`, `applyTravelHomePlanResult`, `processParkedCarPlanStep` |
| `lw3zJ` | Router | 1.9 KB | `GOODS_VEHICLE_CAB_VIEWBOX_WIDTH`, `GOODS_VEHICLE_CAB_VIEWBOX_HEIGHT`, `GOODS_VEHICLE_ICON_COLOR`, `GOODS_VEHICLE_CAB_BODY_PATH`, `GOODS_VEHICLE_CAB_WINDSHIELD_PATH`, `GOODS_VEHICLE_CARGO_BORDER_PX`, `GOODS_VEHICLE_CARGO_BORDER_DARKEN`, `GOODS_VEHICLE_SIDE_ICON_VIEWBOX_HEIGHT` *(+4 more)* |
| `53QK7` | Router | 1.3 KB | `GoodsVehicleIcon` |
| `1OD7p` | Router | 1.2 KB | `HIGHWAY_NOISE_EAR_VOLUME_SCALE`, `TRAFFIC_JAM_NOISE_EAR_VOLUME_SCALE`, `AMBIENT_NOISE_MASTER_VOLUME_SCALE`, `createAmbientNoiseMixState`, `computeAmbientNoiseMixTargets`, `smoothAmbientNoiseMixState` |
| `i51kM` | Router | 3.0 KB | `IndicationMode`, `updateCarIndicationOnGobble`, `right`, `left`, `none`, `none`, `left`, `right` |
| `fUKGN` | Router | 1.8 KB | `isMapPointOnUnlockedTile`, `sampleMapPointHitsLockedTile`, `setHoveredUnlockMarkerTile`, `unlockTile`, `unlockAllTiles` |
| `1Lwfl` | Router | 21.9 KB | `isResidentIdInRange`, `createParallelCarMetadataBuffers`, `ParallelResidentMetadata` |
| `dBgPM` | Router | 5.1 KB | `isTerrainUnlocked`, `isDifficultyUnlocked`, `getTerrainUnlockRequirementText`, `formatUnlockRequirementToPlay`, `getDifficultyUnlockRequirementText`, `findNewContentUnlock`, `getContentUnlockMessage`, `getNextContentUnlockInGame` *(+4 more)* |
| `6Ol51` | Router | 4.8 KB | `JOURNEY_TOKEN_ADJACENCY_MAX_EDGES`, `JOURNEY_TOKEN_ADJACENCY_MAX_NODES`, `createParallelJourneyTokenAdjacencyBuffers`, `ParallelJourneyTokenAdjacency` |
| `a8scP` | Router | 1.6 KB | `KEY_BINDING_ACTIONS`, `DEFAULT_KEY_BINDINGS`, `getBindingKeyFromEvent`, `isBindableKey`, `normalizeKeyBindings`, `assignKeyBinding`, `eventMatchesBindingKey`, `hasBlockingModifier` *(+5 more)* |
| `bVJld` | Router | 3.0 KB | `LandTileUnlockIcon`, `translate(24 0)`, `translate(36 24)`, `translate(12 36)`, `translate(0 24)` |
| `j3N6S` | Router | 0.8 KB | `logTrafficEraserSend`, `getRecentTrafficEraserSends` |
| `kPe38` | Router | 50.0 KB | `MAX_CARS`, `CAR_WORKER_COUNT`, `PATHFINDING_WORKER_COUNT`, `HAPPINESS_WORKER_COUNT` |
| `6qOBP` | Router | 2.1 KB | `NewGameLockIcon`, `getLockTooltipAnchor`, `NewGameLockTooltip`, `useNewGameLockTooltip` |
| `hKEi2` | Router | 3.3 KB | `packLockSet`, `unpackLockSet` |
| `hrDEx` | Router | 2.9 KB | `packResidents`, `unpackResidents` |
| `jOOvi` | Router | 19.5 KB | `PARALLEL_BUCKETED_LOCK_SET_CAPACITY`, `createParallelBucketedLockSetBuffers`, `ParallelBucketedLockSet` |
| `ipWDw` | Router | 147.2 KB | `ParallelPathingManager`, `exit`, `entrance`, `entrance`, `exit`, `entrance`, `entrance`, `entrance` |
| `5nbvi` | Router | 3.0 KB | `parseTutorialTipText`, `getTutorialTipParts`, `TUTORIAL_TIPS`, `PLACE_MINE_TIP`, `PLACE_FISHERY_TIP`, `UNLOCK_TILES_TIP` |
| `3fsUt` | Router | 2.6 KB | `pickStartingUnlockRegion` |
| `9JYQM` | Router | 1.2 KB | `purgeResidentCarOnMainThread` |
| `cC6KX` | Router | 2.3 KB | `registerVerifyWorkerWorldSyncCommand` |
| `4vUOS` | Router | 1.8 KB | `reportWorkerWarning`, `reportWorkerCaughtError`, `#` |
| `7ZtjL` | Router | 0.9 KB | `RESIDENT_CAR_ICON_VIEWBOX_WIDTH`, `RESIDENT_CAR_ICON_VIEWBOX_HEIGHT`, `RESIDENT_CAR_ICON_COLOR`, `RESIDENT_CAR_ICON_BODY_PATH`, `RESIDENT_CAR_ICON_WINDOW_REAR_PATH`, `RESIDENT_CAR_ICON_WINDOW_FRONT_PATH` |
| `13KQv` | Router | 0.6 KB | `ResidentCarIcon` |
| `cQ3IH` | Router | 1.0 KB | `ResidentViewPanel` |
| `32ZRr` | Router | 9.0 KB | `ReusablePathPointArrayPool`, `ResidentCarPath` |
| `4ZnLW` | Router | 4.7 KB | `Router` |
| `cNae4` | Router | 1.1 KB | `runCongestionSweep` |
| `kdlhC` | Router | 5.5 KB | `serializeRouteNodes`, `restoreRouteNodes`, `restorePartitionCarRoutes`, `serializePartitionCar` |
| `8zf7u` | Router | 2.6 KB | `shouldBlockWorldPointer`, `setModalDialogOpen`, `handleUiPointerEnter`, `handleUiPointerLeave` |
| `3HSjl` | Router | 1.4 KB | `startUnlockModeCameraAnimation`, `stepUnlockModeCameraAnimation` |
| `c862D` | Router | 3.2 KB | `stripCarForSave`, `expandCarFromSave`, `compactCarWithoutPathForSave`, `prepareCarJourneyTraceForSave` |
| `dH7z1` | Router | 0.3 KB | `syncDebugSelectedCar` |
| `5clv5` | Router | 1.4 KB | `TileUnlockMarkers` |
| `id4au` | Router | 0.6 KB | `TRAFFIC_ERASER_RADIUS`, `updateTrafficEraserPreview` |
| `8BQf7` | Router | 4.8 KB | `TrafficFlowOverlayIcon`, `TopLeftOverlaysControl` |
| `2zxug` | Router | 1.4 KB | `TRUCK_TRAILER_FRONT_OFFSET`, `TRUCK_TRAILER_LENGTH`, `TRUCK_TRAILER_WIDTH`, `HardLockTail` |
| `8HdpY` | Router | 1.0 KB | `UnlockNotificationPanel` |
| `1wAW3` | Boot | 3.8 KB | `unstable_now`, `unstable_IdlePriority`, `unstable_ImmediatePriority`, `unstable_LowPriority`, `unstable_NormalPriority`, `unstable_Profiling`, `unstable_UserBlockingPriority`, `unstable_cancelCallback` *(+8 more)* |
| `ftLoj` | Router | 0.8 KB | `updateLockDebugViz`, `clearLockDebugViz` |
| `gNJFA` | Router | 0.2 KB | `webworkerExt` |
| `5JksW` | Router | 4.0 KB | `writePathPoints`, `packPathPoints`, `unpackPathPoints`, `packAllCarPaths`, `packAllCarPathsFromChunks`, `unpackAllCarPaths` |

## Economy, Pollution, Noise & Happiness (30)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `7g2qF` | Router | 0.7 KB | `AIR_QUALITY_ICON_VIEWBOX_WIDTH`, `AIR_QUALITY_ICON_VIEWBOX_HEIGHT`, `getAirQualityIconChimneyColorHex`, `AIR_QUALITY_ICON_SMOKE_PUFFS`, `AIR_QUALITY_ICON_CHIMNEY_POINTS`, `getAirQualityIconSmokeColorHex` |
| `lyqVB` | Router | 0.7 KB | `AirQualityIcon` |
| `iUfIw` | Router | 1.4 KB | `AmbientNoiseGrid` |
| `1BCs8` | Router | 2.5 KB | `appendBrushStrokePoint`, `createBrushSelection`, `invalidateBrushDeleteHighlightCache`, `getCachedBrushDeleteDraftCost`, `setBrushDeleteHighlightCache`, `updateBrushDeleteCursorPreview`, `removeBrushDeleteCursorPreview` |
| `qIEGF` | Router | 1.9 KB | `createAmbientNoiseAudioController` |
| `jL0rC` | Router | 1.7 KB | `createEmptySatisfactionDeficitAggregates`, `getTotalSatisfaction`, `getVisibleSatisfactionDeficitEntries`, `formatSatisfactionDeficitValue`, `terrainViewModeByFactorId`, `getSatisfactionDeficitTitle`, `getSatisfactionDeficitOverlayTarget` |
| `dMkvN` | Router | 0.9 KB | `createNoise2D` |
| `cp1Ub` | Router | 0.4 KB | `getAirQualityHappinessAtMapPoint`, `getQuietnessHappinessAtMapPoint` |
| `jE89m` | Router | 0.2 KB | `getHappinessIconMutedGrey`, `getHappinessIconMutedGreyHex` |
| `j9quy` | Router | 0.3 KB | `getPollutionUnhappinessRadiusMapUnits` |
| `71CUB` | Router | 0.8 KB | `getSatisfactionExplanationForFactorId`, `getSelectedOverlayExplanation` |
| `9XAt9` | Router | 1.3 KB | `HAPPINESS_UNKNOWN_OVERLAY_COLOR`, `getHappinessBarFillColorRgb`, `getHappinessBarFillColor` |
| `2qnUS` | Router | 0.4 KB | `HAPPINESS_UNKNOWN_SENTINEL`, `isHappinessValueKnown`, `getOverallHappinessFromValues` |
| `7dHB8` | Router | 1.3 KB | `HappinessFaceSvg` |
| `eujHj` | Router | 1.0 KB | `HappinessFactorIcon` |
| `g3KCC` | Router | 6.7 KB | `invalidateNearbyKindExitIndex`, `fastPickDestinationNearbyWithIncomingVisitorCapacityFromStartNodes` |
| `HQ6Kg` | Router | 0.7 KB | `NoiseLayer` |
| `hF47W` | Router | 0.7 KB | `packPollutionGrid`, `unpackPollutionGrid` |
| `l6fL7` | Router | 0.8 KB | `pickAcrossMapDestinationByIncomingVisitorCapacity` |
| `d9GJQ` | Router | 4.5 KB | `POLLUTION_CELL_SIZE`, `createParallelPollutionGridBuffers`, `ParallelPollutionGrid` |
| `bOoVn` | Router | 1.1 KB | `pushGap`, `readGapHistoryChronological`, `writeGapHistoryChronological`, `clearGapHistory`, `getAccessSatisfactionFromGapHistory` |
| `blpSz` | Router | 5.7 KB | `QUIETNESS_ICON_VIEWBOX_WIDTH`, `QUIETNESS_ICON_VIEWBOX_HEIGHT`, `getQuietnessIconSvgChildren` |
| `5uH1F` | Router | 0.4 KB | `QuietnessIcon` |
| `i56n4` | Router | 0.3 KB | `registerDerivedResourceAccessSatisfaction`, `registerGoodsResourceTotals`, `getGoodsResourceTotals`, `getDerivedResourceAccessSatisfaction` |
| `dWOmt` | Router | 0.8 KB | `RESOURCE_ICON_VIEWBOX_WIDTH`, `RESOURCE_ICON_VIEWBOX_HEIGHT`, `RESOURCE_ICON_LAYERS`, `getResourceIconLayerFillColor`, `transformResourceIconPoints` |
| `90RkR` | Router | 0.8 KB | `RESOURCE_NEED_INDEX`, `RESOURCE_NEED_COUNT`, `RESOURCE_DEFINITIONS` |
| `kWYOf` | Router | 0.6 KB | `ResourceIcon` |
| `37Phg` | Router | 0.6 KB | `sampleAmbientNoiseProbes` |
| `lpoYr` | Router | 0.7 KB | `TopRightMoneyDisplay` |
| `gs8fX` | Router | 0.9 KB | `updatePollutionDiffusion` |

## Terrain, Map, Tiles & Shadows (36)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `dvMIe` | Router | 0.2 KB | `ACROSS_MAP_ICON_VIEWBOX_WIDTH`, `ACROSS_MAP_ICON_VIEWBOX_HEIGHT` |
| `5khDb` | Router | 3.8 KB | `AcrossMapIcon` |
| `bXGpV` | Router | 7.4 KB | `assignAlpineCellTypesFromValleyVoronoi` |
| `luPLz` | Router | 1.3 KB | `bakeTerrainTopTypeGrid` |
| `2RVy2` | Router | 152.4 KB | `BarController`, `BubbleController`, `DoughnutController`, `LineController`, `PolarAreaController`, `PieController`, `RadarController`, `ScatterController` *(+12 more)* |
| `cq0UX` | Router | 2.2 KB | `BIOME_TERRAIN_COLORS`, `BIOME_MOUNTAIN_RIBBONS`, `TERRAIN_COLOR_WATER`, `TERRAIN_COLOR_MOUNTAIN`, `TERRAIN_COLOR_GRASS`, `TERRAIN_COLOR_LAND`, `MOUNTAIN_HEIGHT`, `getActiveBiomeTerrainColors` *(+2 more)* |
| `cghJ1` | Router | 0.5 KB | `CAMERA_ZOOM_FACTOR`, `KEY_ZOOM_RATE_PER_SECOND`, `KEY_ZOOM_MAX_FRAME_SECONDS`, `CAMERA_MAX_ZOOM`, `HIGH_LEVEL_MAP_ZOOM_THRESHOLD`, `getCameraMaxZoom`, `clampCameraZoom`, `getZoomAwareStrokeWidth` |
| `pQySL` | Router | 0.3 KB | `createMountainCastShadowLodSystem`, `updateMountainCastShadowLodSystem` |
| `cJ99F` | Router | 0.3 KB | `createTaggedTerrainShapeGraphics` |
| `eesgK` | Router | 2.0 KB | `DEFAULT_MAP_SIZE`, `MIN_POINT_SPACING`, `MAX_POINT_SPACING`, `CHANNEL_COUNT_DIVISOR`, `MIN_EDGE_LENGTH`, `MAP_VORONOI_PADDING`, `generateGrid` |
| `4j4D5` | Router | 108.4 KB | `elevatedShadow` |
| `2w5wg` | Router | 0.5 KB | `ElevationBadge` |
| `fEHeB` | Router | 6.0 KB | `fillPerfStressMap`, `createPerfStressSaveState` |
| `7rgTH` | Router | 11.1 KB | `FIX_ISOLATED_LAND_ADOPT_NEIGHBOR_CELL_TYPES`, `participatesInFixIsolatedCells`, `canReceiveOverlayTerrain`, `canHaveMountainsOnTop`, `computeMapComponents`, `getAllComponents`, `getComponentDepth`, `getComponentOutline` *(+1 more)* |
| `3eSgq` | Router | 0.2 KB | `getCameraWorldCenter`, `getMapContainerPositionForWorldCenter` |
| `03qFr` | Router | 0.6 KB | `getFilenameToDebugIdMap` |
| `b6Wo6` | Router | 0.8 KB | `getFramePerfToggles`, `getFramePerfSamples`, `getLatestFramePerfSample`, `subscribeFramePerf`, `setFramePerfToggle`, `getPreferredPixiResolution`, `getIsShadowLodCappedBelowFinest`, `publishFramePerfSample` |
| `30f9b` | Router | 0.1 KB | `getMapDistanceAlong` |
| `f3Wdn` | Router | 0.4 KB | `getMountainColorForFacingAngle` |
| `bp316` | Router | 0.8 KB | `getShadowLodSystems`, `applyPixiResolution`, `applyFramePerfToggles` |
| `kXNo7` | Router | 1.2 KB | `getTerrainOverlayConfigs` |
| `70dcm` | Router | 0.4 KB | `getTerrainTopTypeAtMapPoint`, `sampleMapPointHitsTerrainObstacle` |
| `jf7xU` | Router | 0.2 KB | `markTransientMapOverlay`, `isTransientMapOverlay` |
| `akRnM` | Router | 3.5 KB | `MOUNTAIN_SHADOW_OPACITY`, `decimateMountainRibbonLayersForCoarseShadow`, `getMountainRibbonLayerColor`, `getMountainRibbonLayers`, `getMountainRibbonShadowPolygons` |
| `WppSZ` | Router | 3.7 KB | `OVERLAP_DISTANCE_THRESHOLD`, `OVERLAP_ELEVATION_THRESHOLD`, `getConstructionOverlaps`, `constructionHasExistingOverlap` |
| `erttM` | Router | 0.2 KB | `prebakeAllToolbarIconBitmaps` |
| `eNerK` | Router | 7.5 KB | `remapDraftConstructionActionIds` |
| `ipx1H` | Router | 6.5 KB | `resetShadowLodBakeCount`, `getShadowLodBakeCount`, `createShadowLodSystem`, `markShadowLodDirty`, `invalidateShadowLodSystem`, `updateShadowLodSystem`, `flushShadowLodSystemForCapture`, `destroyShadowLodSystem` |
| `eCcTl` | Router | 0.5 KB | `TARGET_TILE_SIZE`, `deriveTileSize`, `getAllTiles` |
| `3y38c` | Router | 20.0 KB | `Terrain` |
| `lz5kL` | Router | 0.3 KB | `TERRAIN_DEFINITIONS` |
| `fivhC` | Router | 0.9 KB | `TERRAIN_TOP_TYPE_GRID_CELL_SIZE`, `EMPTY_TERRAIN_TOP_TYPE_BYTE`, `CELL_TYPE_TO_BYTE`, `createEmptyTerrainTopTypeGrid`, `createFilledTerrainTopTypeGrid` |
| `bM3gX` | Router | 3.4 KB | `TerrainCanvas` |
| `4uCx0` | Router | 13.7 KB | `TerrainPreviewGraphic` |
| `jhfqN` | Router | 0.4 KB | `UNIFORM_TYPES_VALUES`, `UNIFORM_TYPES_MAP` |
| `8dNdj` | Router | 4.8 KB | `WATER_INNER_SHADOW_ALPHA`, `bakeWaterInnerShadowSprite`, `bakeMountainOuterShadowSprite`, `bakeMountainCastShadowSprite`, `bakePolygonShadowTileSprite`, `bakeContainerShadowTileSprite` |

## Progression, Saves & Settings (14)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `6HMSp` | Router | 2.2 KB | `AUTOSAVE_INTERVAL_MS`, `AUTOSAVE_SLOT_NAMES`, `readAutosaveRegistry`, `writeAutosaveRegistry`, `sourceKeysEqual`, `resolveAutosaveSlotName`, `upsertAutosaveRegistryEntry`, `removeAutosaveRegistryEntryByName` *(+1 more)* |
| `lAjA8` | Router | 3.0 KB | `DevelopmentPackProgress` |
| `2yd5D` | Router | 8.0 KB | `formatSavedAgo`, `SaveGameBrowser` |
| `fifBi` | Router | 5.0 KB | `getAppSettings`, `getEffectiveHighPixelDensity`, `subscribeAppSettings`, `updateAppSettings`, `ensureAppSettingsLoaded`, `getPreviewTheme` |
| `ivZgo` | Router | 1.1 KB | `installSteamAchievementSync` |
| `98TgQ` | Router | 0.1 KB | `IS_BETA_BUILD`, `isSaveIncompatibleWithThisBuild` |
| `24roR` | Router | 1.9 KB | `LoadingSaveOverlay` |
| `lYfIt` | Router | 5.1 KB | `migrateSaveObjectToLatest`, `encodeSaveObject`, `decodeSaveObjectForHydrate` |
| `6wdhg` | Router | 9.7 KB | `SaveState` |
| `7R9Wv` | Router | 0.7 KB | `SettingsPage` |
| `4P6kg` | Router | 13.7 KB | `SettingsPanel` |
| `1KHqu` | Router | 10.5 KB | `TutorialTipsPanel` |
| `a1sFD` | Router | 0.3 KB | `useAppSettings` |
| `vnJ6K` | Router | 9.0 KB | `VOLUME_LEVEL_MAX`, `WASD_PAN_SPEEDS`, `WASD_PAN_SPEED_MULTIPLIERS`, `isStaticHost`, `savePreviewUrl`, `writeSaveRecord`, `writeSavePreview`, `readSaveRecord` *(+6 more)* |

## UI, Menus, Theme & Input (36)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `kOtNC` | Router | 0.3 KB | `addPageListener`, `removePageListener` |
| `gNrZw` | Router | 0.5 KB | `attachMenuUiClickSfx` |
| `g40dk` | Router | 0.6 KB | `bakeSvgMarkupToPngDataUrl` |
| `jjbCG` | Router | 1.6 KB | `buildArcToSvg` |
| `faLmb` | Router | 4.0 KB | `captureCurrentThemeGamePreviewPngBlob` |
| `5lkDk` | Router | 3.8 KB | `CreditsPage` |
| `15KFz` | Router | 0.8 KB | `ExitGameDialog`, `GraphicsLostDialog` |
| `iK8wH` | Router | 0.2 KB | `extractSvgUrlId` |
| `8Eurq` | Router | 0.5 KB | `GameButton` |
| `cnx0j` | Router | 0.7 KB | `GameDialog` |
| `30GNH` | Router | 5.8 KB | `GameMenuOverlay` |
| `cyWuI` | Router | 2.1 KB | `GameMultiButton` |
| `31eCZ` | Router | 1.0 KB | `getGridCrosspieceCountForWidth`, `getGridSubCrosspieceCountForLength`, `getGridSubCrosspieceFractionsAlongLength`, `getGridCrosspieceFractionsAlongWidth`, `resolveGridPreviewFrame` |
| `9nNmt` | Boot | 0.6 KB | `getLocalisationLanguage`, `subscribeLocalisationLanguage`, `setLocalisationLanguage`, `t` |
| `h1BFZ` | Router | 14.8 KB | `isVideoRecordingActive`, `attachVideoRecorderHost`, `detachVideoRecorderHost`, `toggleVideoRecorderPanel`, `_`, `-`, `_` |
| `8ULsK` | Router | 3.1 KB | `KeyBindingsPanel` |
| `aCVng` | Router | 0.6 KB | `LoadGamePage` |
| `4aR6e` | Boot | 202.4 KB | `LOCALISATION_KEYS`, `LOCALISATION_STRINGS` |
| `d9Mr8` | Boot | 1.9 KB | `LOCALISATION_LANGUAGE_NATIVE_NAMES`, `getIntlLocale`, `isLocalisationLanguage`, `detectDefaultLocalisationLanguage`, `applyLocalisationLanguage`, `cycleLocalisationLanguage`, `-` |
| `gCciw` | Router | 4.5 KB | `MainMenu` |
| `25Z9o` | Router | 5.2 KB | `MENU_BG_BLUR_PX`, `createBlurredImageUrl`, `usePreviewImageFadeIn`, `useMenuImage`, `MenuBackground`, `image/png` |
| `5kNWc` | Router | 0.9 KB | `MenuConfirmDialog` |
| `hDWaT` | Router | 2.5 KB | `MouseTooltip` |
| `cfSCH` | Router | 13.5 KB | `NewGamePage` |
| `lwWDT` | Router | 1.0 KB | `parseSVGDefinitions` |
| `66BsB` | Router | 0.1 KB | `parseSVGFloatAttribute` |
| `b2eG6` | Router | 1.4 KB | `parseSVGPath` |
| `cEiD3` | Router | 1.6 KB | `parseSVGStyle` |
| `h6eat` | Router | 2.7 KB | `rebuildWorldForVisualTheme` |
| `bRkOe` | Router | 2.9 KB | `ReportProblemDialog` |
| `6ph3G` | Router | 2.5 KB | `SVGParser`, `evenodd` |
| `1AMH2` | Boot | 5.7 KB | `syncGameCursor` |
| `ilJyy` | Router | 0.2 KB | `ToolbarTooltipTitle` |
| `7viEY` | Router | 3.4 KB | `updateGridPreview` |
| `8w37T` | Router | 0.3 KB | `useMenuEscape` |
| `cDsVp` | Boot | 0.4 KB | `writeStoredUiLanguage`, `bootstrapLocalisationLanguage` |

## Audio, Music & SFX (5)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `1JlYf` | Router | 2.1 KB | `createGameMusicController` |
| `tSbvL` | Router | 0.4 KB | `installAudioFocusSuspend` |
| `1GCZp` | Router | 0.5 KB | `loadSound` |
| `lVhdV` | Router | 0.9 KB | `playUiSfx` |
| `8thuK` | Router | 0.3 KB | `sound`, `filters`, `webaudio` |

## Core, Camera, Undo & Diagnostics (21)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `bgvGF` | Router | 0.3 KB | `_enhanceErrorWithSentryInfo` |
| `2RdfK` | Router | 0.5 KB | `_INTERNAL_flushLogsBuffer` |
| `lV7sH` | Router | 0.4 KB | `addGlobalErrorInstrumentationHandler` |
| `g3XV5` | Router | 0.9 KB | `applyAggregateErrorsToEvent` |
| `5BUtL` | Router | 2.8 KB | `browserApiErrorsIntegration` |
| `fxaGh` | Router | 0.9 KB | `CONSOLE_LEVELS`, `originalConsoleMethods`, `consoleSandbox`, `debug` |
| `idhBv` | Router | 0.5 KB | `createLogEnvelope` |
| `fKzCQ` | Router | 0.1 KB | `DEBUG_BUILD` |
| `9Wxai` | Router | 0.1 KB | `DEBUG_BUILD` |
| `4D5ST` | Router | 0.1 KB | `DEBUG_BUILD` |
| `4gYPf` | Router | 0.6 KB | `DraftIdAllocator` |
| `iJQ0k` | Router | 3.4 KB | `exceptionFromError`, `eventFromException`, `eventFromUnknownInput`, `eventFromMessage` |
| `5G3NN` | Router | 0.2 KB | `getBreadcrumbLogLevelFromHttpStatusCode` |
| `4fOlm` | Router | 1.4 KB | `isError`, `isErrorEvent`, `isDOMError`, `isDOMException`, `isString`, `isParameterizedString`, `isPrimitive`, `isPlainObject` *(+5 more)* |
| `c3hw7` | Router | 0.3 KB | `linkedErrorsIntegration` |
| `6WtVg` | Router | 3.1 KB | `logDeleteHighlightDebugDump` |
| `g91Tp` | Router | 7.8 KB | `registerDebugConsoleCommands` |
| `4ypqQ` | Router | 2.2 KB | `resetConstructionLog`, `beginConstructionLogEntry`, `finishConstructionLogEntry`, `getConstructionLogReport` |
| `f5Ojv` | Router | 9.5 KB | `rollBackLastConfirmInOpenGroup`, `undoLastAction`, `applyUndoSubRecord`, `validateUndoSubRecord` |
| `6svzS` | Router | 0.6 KB | `SENTRY_BUFFER_FULL_ERROR`, `makePromiseBuffer` |
| `gUtgO` | Router | 1.5 KB | `WINDOW`, `shouldIgnoreOnError`, `wrap`, `getHttpRequestData` |

## Other Game Modules (343)

| Parcel ID | Bundle | Size | Exported Symbols |
| :--- | :--- | ---: | :--- |
| `submit` | Router | 61.5 KB | ` at `, `componentStack` |
| `5R2tS` | Boot | 3.6 KB | `__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE`, `createPortal`, `flushSync`, `preconnect`, `prefetchDNS`, `preinit`, `preinitModule`, `preload` *(+6 more)* |
| `dsRh8` | Router | 0.4 KB | `_getTraceInfoFromScope` |
| `4RQRV` | Router | 0.5 KB | `_INTERNAL_flushMetricsBuffer` |
| `dc48k` | Router | 0.3 KB | `_setSpanForScope`, `_getSpanForScope` |
| `cJHPn` | Router | 0.2 KB | `a`, `unsafeEvalSupported` |
| `j9OVc` | Router | 2.4 KB | `AbstractText`, `ensureTextOptions` |
| `i6O6Q` | Router | 0.7 KB | `AccessCategoryIcon` |
| `7zh8h` | Router | 8.3 KB | `AccessibilitySystem`, `off`, `polite`, `additions`, `text`, `assertive`, `polite` |
| `3Qq0w` | Router | 0.2 KB | `addAutoIpAddressToSession` |
| `9zLXd` | Router | 0.3 KB | `addBits` |
| `6El1G` | Router | 0.4 KB | `addBreadcrumb` |
| `764fP` | Router | 1.8 KB | `addClickKeypressInstrumentationHandler` |
| `k8iNH` | Router | 0.7 KB | `addConsoleInstrumentationHandler` |
| `8SJ8d` | Router | 1.9 KB | `addFetchInstrumentationHandler` |
| `hjwRy` | Router | 0.5 KB | `addGlobalUnhandledRejectionInstrumentationHandler` |
| `ab4RO` | Router | 0.6 KB | `addHandler`, `maybeInstrument`, `triggerHandlers` |
| `cUi0M` | Router | 0.8 KB | `addHistoryInstrumentationHandler` |
| `jzlb7` | Router | 0.2 KB | `addMaskBounds` |
| `4vXk0` | Router | 0.5 KB | `addMaskLocalBounds` |
| `iCp49` | Router | 0.5 KB | `addProgramDefines` |
| `bpKwC` | Router | 32.7 KB | `aG`, `ac`, `k`, `b`, `i`, `g`, `O`, `v` *(+104 more)* |
| `eZNG5` | Router | 0.7 KB | `AlphaFilter` |
| `7h8HJ` | Router | 0.7 KB | `AlphaMask` |
| `c0ZYE` | Router | 2.1 KB | `applyScopeDataToEvent`, `getCombinedScopeData` |
| `8gINE` | Router | 0.3 KB | `applySdkMetadata` |
| `b6Dv3` | Router | 0.4 KB | `AREA_DELETE_SHAPES`, `normalizeAreaDeleteShape`, `normalizeAreaDeleteScope`, `getAreaDeleteBrushRadius` |
| `gIPW8` | Router | 0.1 KB | `assignWithIgnore` |
| `29oNY` | Router | 1.1 KB | `baggageHeaderToDynamicSamplingContext`, `dynamicSamplingContextToSentryBaggageHeader` |
| `xZ5a3` | Router | 1.1 KB | `BatchableGraphics` |
| `4rmMq` | Router | 4.8 KB | `Batcher` |
| `6Ogkc` | Router | 0.7 KB | `BatchGeometry` |
| `bRzRK` | Router | 0.3 KB | `BatchTextureArray` |
| `8ifkW` | Router | 0.9 KB | `bgr2rgb`, `getGlobalMixin` |
| `61KiY` | Router | 0.6 KB | `BigPool` |
| `awcfo` | Router | 0.9 KB | `BindGroup` |
| `fjh4o` | Router | 5.1 KB | `BiomeMedals` |
| `eE5Ke` | Router | 0.4 KB | `BLEND_TO_NPM`, `STENCIL_MODES` |
| `1mptL` | Router | 2.9 KB | `BlurFilter` |
| `kB8Id` | Router | 1.1 KB | `BlurFilterPass` |
| `gRMzc` | Router | 3.5 KB | `breadcrumbsIntegration`, ` ` |
| `9OKiP` | Router | 0.5 KB | `BrowserAdapter` |
| `iA8uc` | Router | 0.2 KB | `browserExt` |
| `bG2I6` | Router | 0.9 KB | `browserSessionIntegration` |
| `6ZWSX` | Router | 23.9 KB | `Buffer`, `INSPECT_MAX_BYTES`, `$1 `, `code` |
| `ed3zq` | Router | 1.6 KB | `buildAccessGapReport` |
| `lI2iN` | Router | 0.9 KB | `buildAdaptiveBezier` |
| `eRV6E` | Router | 0.6 KB | `buildAdaptiveQuadratic` |
| `aiLPr` | Router | 0.3 KB | `buildArc` |
| `boMdH` | Router | 0.5 KB | `buildArcTo` |
| `dY2iR` | Router | 1.5 KB | `buildCircle`, `buildEllipse`, `buildRoundedRectangle` |
| `1mKkK` | Router | 2.4 KB | `buildContextBatches` |
| `46SPq` | Router | 3.3 KB | `buildLine` |
| `7pahp` | Router | 0.4 KB | `buildPixelLine` |
| `ei7YJ` | Router | 0.3 KB | `buildPolygon` |
| `7DIxn` | Router | 0.5 KB | `buildRectangle` |
| `iAUCq` | Router | 0.4 KB | `buildTriangle` |
| `kVCUp` | Router | 0.3 KB | `buildUvs`, `buildSimpleUvs` |
| `2IhKp` | Router | 1.1 KB | `Cache` |
| `9atlQ` | Router | 0.5 KB | `cacheAsTextureMixin` |
| `8xl7d` | Router | 1.2 KB | `CanvasSource` |
| `kQ0sT` | Router | 1.0 KB | `captureException`, `captureEvent`, `startSession`, `captureSession` |
| `isEZp` | Router | 0.5 KB | `chainAndCopyPromiseLike` |
| `lK289` | Router | 0.4 KB | `checkChildrenDidChange` |
| `awsWF` | Router | 0.6 KB | `checkMaxIfStatementsInShader` |
| `236jP` | Router | 2.4 KB | `childrenHelperMixin` |
| `hFYOq` | Router | 0.3 KB | `CLEAR` |
| `l03F0` | Router | 0.9 KB | `clearPeriodicCheckProbeViz`, `replacePeriodicCheckProbeViz` |
| `acs5H` | Router | 11.0 KB | `Client` |
| `d1s7O` | Router | 0.1 KB | `closePointEps`, `curveEps` |
| `49nq9` | Router | 0.8 KB | `collectRenderablesMixin` |
| `a2eTA` | Router | 4.6 KB | `Color` |
| `bFoGN` | Router | 7.1 KB | `Color` |
| `cNnNT` | Router | 0.4 KB | `colorBit`, `colorBitGl` |
| `erZA3` | Router | 5.5 KB | `colord`, `extend` |
| `lLQso` | Router | 0.3 KB | `ColorMask` |
| `cm9HO` | Router | 5.3 KB | `ColorMatrixFilter` |
| `i8pLT` | Router | 1.0 KB | `compileHighShader`, `compileHighShaderGl` |
| `3JBHn` | Router | 0.7 KB | `compileHighShaderGpuProgram`, `compileHighShaderGlProgram` |
| `jJet4` | Router | 0.2 KB | `compileHooks` |
| `ak3Em` | Router | 0.4 KB | `compileInputs` |
| `9hCqF` | Router | 0.6 KB | `compileOutputs` |
| `3Fx1I` | Router | 0.2 KB | `confirmDraftFaultInjection`, `confirmDraftFaultPoint` |
| `7HeVp` | Router | 6.4 KB | `connectDirectedPoints` |
| `kykIT` | Router | 0.5 KB | `conversationIdIntegration` |
| `3CHiv` | Router | 0.1 KB | `convertToList` |
| `lFsLg` | Router | 1.0 KB | `convertTransactionEventToSpanJson`, `convertSpanJsonToTransactionEvent` |
| `5Oad7` | Router | 0.1 KB | `copySearchParams` |
| `cG3F0` | Router | 0.3 KB | `createClientReportEnvelope` |
| `iUb1O` | Router | 2.6 KB | `createConstructionStage`, `commitConstructionStage` |
| `2EVZh` | Router | 2.1 KB | `createEnvelope`, `addItemToEnvelope`, `forEachEnvelopeItem`, `envelopeContainsItemType`, `serializeEnvelope`, `createSpanEnvelopeItem`, `createAttachmentEnvelopeItem`, `envelopeItemTypeToDataCategory` *(+2 more)* |
| `9kWs1` | Router | 0.2 KB | `createIdFromString` |
| `aYKjA` | Router | 0.5 KB | `createMetricEnvelope` |
| `fQDlp` | Router | 1.0 KB | `createSessionEnvelope`, `createEventEnvelope` |
| `8F3vm` | Router | 0.4 KB | `createStringVariations` |
| `j1i7q` | Router | 0.1 KB | `cullingMixin` |
| `eopnx` | Router | 0.6 KB | `cultureContextIntegration` |
| `k4VrK` | Router | 0.4 KB | `dateTimestampInSeconds`, `timestampInSeconds` |
| `fW1oP` | Router | 1.1 KB | `dedupeIntegration` |
| `4Baka` | Router | 0.1 KB | `DEFAULT_ENVIRONMENT` |
| `kqMGl` | Router | 1.5 KB | `DEFAULT_TRANSPORT_BUFFER_SIZE`, `createTransport` |
| `5RxDh` | Router | 1.2 KB | `DefaultBatcher` |
| `co7Oj` | Router | 0.7 KB | `defaultPiiToCollectionOptions` |
| `bBMVz` | Router | 0.5 KB | `DefaultShader` |
| `209lv` | Router | 1.5 KB | `defaultStackParser` |
| `dr868` | Router | 0.1 KB | `definedProps` |
| `7blVu` | Router | 1.7 KB | `detectVideoAlphaMode` |
| `bvBVk` | Router | 0.6 KB | `DistortionFilter`, `EqualizerFilter`, `Filter`, `MonoFilter`, `ReverbFilter`, `StereoFilter`, `StreamFilter`, `TelephoneFilter` |
| `29Dd8` | Router | 0.6 KB | `DistortionFilter` |
| `iCGeI` | Router | 0.1 KB | `DOMAdapter` |
| `bqDT5` | Router | 1.2 KB | `draftEntryTooCloseToAdjacentMouth` |
| `1g2Cv` | Router | 1.6 KB | `dsnToString`, `extractOrgIdFromClient`, `makeDsn` |
| `apXS2` | Router | 1.5 KB | `effectsMixin` |
| `zwuDY` | Router | 0.4 KB | `ensureIsBuffer` |
| `67Nsh` | Router | 0.4 KB | `ensurePrecision`, `precision mediump` |
| `dQjt2` | Router | 1.4 KB | `epsilon`, `splitter`, `resulterrbound`, `sum`, `sum_three`, `scale`, `negate`, `estimate` *(+1 more)* |
| `hC4G7` | Router | 2.1 KB | `EqualizerFilter` |
| `a7tnm` | Router | 0.7 KB | `estimateVram`, `formatMegabytes` |
| `g23BU` | Router | 3.8 KB | `expandDeletionSectionRangesForOrphanStubs`, `syncDeletionLocatorsToSectionRanges`, `isZeroLengthDeletionRange` |
| `hvzQG` | Router | 0.5 KB | `extensions`, `mimes`, `supported` |
| `iuB9z` | Router | 2.0 KB | `ExtensionType`, `AccessibilitySystem`, `Application`, `LoaderParserPriority`, `DOMAdapter`, `defaultFilterVert`, `AlphaFilter`, `BlurFilter` *(+22 more)* |
| `i9BKe` | Router | 2.2 KB | `ExtensionType`, `extensions` |
| `7j3L3` | Router | 0.9 KB | `extractAttributesFromGpuProgram` |
| `3cQ5s` | Router | 0.7 KB | `extractGenAiSpansFromEvent` |
| `ceyhm` | Router | 0.7 KB | `extractStructAndGroups` |
| `1tfR4` | Router | 0.2 KB | `fastCopy` |
| `6p113` | Router | 1.3 KB | `FastPriorityQueue` |
| `7FeSY` | Router | 1.3 KB | `fill`, `markFunctionWrapped`, `addNonEnumerableProperty`, `getOriginalFunction`, `convertToPlainObject`, `extractExceptionKeysForMessage` |
| `gwwtL` | Router | 3.0 KB | `FillGradient` |
| `ktCpi` | Router | 0.9 KB | `FillPattern` |
| `9VzmD` | Router | 115.8 KB | `FillRule`, `JoinType`, `EndType`, `ClipperOffset`, `difference`, `isPositive`, `minkowskiSum`, `union` |
| `cyJPl` | Router | 0.4 KB | `filterCollectedUrl`, `filterCollectedUrlQuery` |
| `6Bj2k` | Router | 0.4 KB | `FILTERED_VALUE`, `PII_HEADER_SNIPPETS`, `SENSITIVE_KEY_SNIPPETS` |
| `iNfnU` | Router | 0.3 KB | `filterQueryParams` |
| `6PFDx` | Router | 0.3 KB | `filterUrlQuery` |
| `kkVML` | Router | 0.9 KB | `findMixin` |
| `fI0NC` | Router | 0.5 KB | `fontStringFromTextStyle` |
| `dhm8D` | Router | 0.2 KB | `formatDraftConstructionDistance` |
| `1fKXV` | Router | 3.8 KB | `FramePerfChart` |
| `aNMJx` | Router | 0.4 KB | `functionToStringIntegration` |
| `h4sdk` | Router | 0.3 KB | `GAUSSIAN_VALUES` |
| `dhWiT` | Router | 0.5 KB | `generateBlurFragSource` |
| `4oOOy` | Router | 0.3 KB | `generateBlurGlProgram` |
| `1ThDi` | Router | 0.8 KB | `generateBlurProgram` |
| `diA5d` | Router | 1.3 KB | `generateBlurVertSource` |
| `50ACd` | Router | 2.7 KB | `generateFjordsPeninsulas`, `assignFjordsCellTypesFromPeninsulas` |
| `eebg6` | Router | 0.6 KB | `generateGpuLayoutGroups` |
| `gwiyt` | Router | 0.2 KB | `generateLayoutHash` |
| `fOg4H` | Router | 0.5 KB | `generateSentryTraceHeader`, `generateTraceparentHeader` |
| `6XitK` | Router | 0.8 KB | `generateTextStyleKey` |
| `ikSZA` | Router | 2.4 KB | `generateTextureBatchBit`, `generateTextureBatchBitGl` |
| `34u7a` | Router | 0.6 KB | `generateTextureMatrix` |
| `2QJTU` | Router | 0.2 KB | `generateTraceId`, `generateSpanId` |
| `eN26f` | Router | 0.2 KB | `getAdjustedBlendModeBlend` |
| `7YCyf` | Router | 0.2 KB | `getAsyncContextStrategy` |
| `kavUV` | Router | 1.3 KB | `getAttributeInfoFromFormat` |
| `10zIa` | Router | 0.3 KB | `getBatchSamplersUniformGroup` |
| `5VulJ` | Router | 0.2 KB | `getCapturedScopesOnSpan` |
| `kGYVh` | Router | 1.0 KB | `getCurrentScope`, `getIsolationScope`, `getGlobalScope`, `withScope`, `getClient`, `getTraceContextFromScope` |
| `5MoSi` | Router | 0.3 KB | `getDefaultCurrentScope`, `getDefaultIsolationScope` |
| `ezKtQ` | Router | 0.4 KB | `getDefaultUniformValue` |
| `hmzRz` | Router | 2.7 KB | `getDraftMouthProblem` |
| `jdzJv` | Router | 1.7 KB | `getDynamicSamplingContextFromScope`, `getDynamicSamplingContextFromSpan` |
| `1dwxw` | Router | 0.5 KB | `getEnvelopeEndpointWithUrlEncodedAuth` |
| `3hzRR` | Router | 1.3 KB | `getFastGlobalBoundsMixin` |
| `dYcXX` | Router | 0.4 KB | `getGeometryBounds` |
| `iskjc` | Router | 0.9 KB | `getGlobalBounds`, `updateTransformBackwards` |
| `6NtaA` | Router | 10.2 KB | `getGridConstructionAction` |
| `lBLPp` | Router | 1.5 KB | `getIntegrationsToSetup`, `setupIntegrations`, `setupIntegration`, `afterSetupIntegrations`, `defineIntegration` |
| `j68wk` | Router | 0.8 KB | `getLocalBounds` |
| `3X1cb` | Router | 0.5 KB | `getLocationHref`, `getComponentName` |
| `c1vp1` | Router | 0.3 KB | `getMaxFragmentPrecision` |
| `1EHMq` | Router | 0.3 KB | `getMaxTexturesPerBatch` |
| `8nkNK` | Router | 0.9 KB | `getMouthsSharingZones`, `sharedZoneProblem` |
| `b3dPo` | Router | 0.7 KB | `getNativeImplementation`, `clearCachedImplementation` |
| `hZ65T` | Router | 0.5 KB | `getNextPoint`, `getPreviousPoint` |
| `168p3` | Router | 0.2 KB | `getOrientationOfPoints` |
| `6fEDS` | Router | 0.2 KB | `getSequenceAttribute` |
| `eGYpZ` | Router | 1.3 KB | `getStackAsyncContextStrategy` |
| `ckKKH` | Router | 0.2 KB | `getTestContext` |
| `beJMG` | Router | 0.4 KB | `getTextureBatchBindGroup` |
| `bZmEx` | Router | 0.1 KB | `GLOBAL_OBJ` |
| `gqB8a` | Router | 2.1 KB | `globalHandlersIntegration` |
| `8hMvn` | Router | 0.7 KB | `globalUniformsBit`, `globalUniformsBitGl` |
| `fK92B` | Router | 1.3 KB | `GlProgram` |
| `6j7wq` | Router | 1.4 KB | `GpuProgram` |
| `2RwkA` | Router | 1.1 KB | `groupD8` |
| `8cQi8` | Router | 0.3 KB | `hasSkipNormalizationHint`, `getNormalizationDepthOverrideHint` |
| `4XLci` | Router | 0.3 KB | `hasSpansEnabled` |
| `jvG23` | Router | 0.1 KB | `hasSpanStreamingEnabled` |
| `iD0kK` | Router | 1.9 KB | `htmlTreeAsString`, `getAttribute` |
| `luQl0` | Router | 0.6 KB | `HTTP_REQUEST_HEADER_KEY_BASE`, `SENTRY_OP`, `SENTRY_SDK_NAME`, `SENTRY_SDK_VERSION`, `SENTRY_SEGMENT_ID`, `SENTRY_SEGMENT_NAME`, `SENTRY_TRACE_LIFECYCLE`, `URL_FULL` *(+1 more)* |
| `hM7A5` | Router | 0.8 KB | `httpContextIntegration` |
| `aQPld` | Router | 0.8 KB | `ImageSource` |
| `5K5zC` | Router | 3.0 KB | `inboundFiltersIntegration` |
| `jJkIG` | Router | 1.2 KB | `init` |
| `diSl5` | Router | 0.4 KB | `initAndBind` |
| `9Zsfg` | Router | 0.2 KB | `injectBits` |
| `3Hbxe` | Router | 0.1 KB | `insertVersion` |
| `dK5Jn` | Router | 0.4 KB | `InstructionSet` |
| `2DZRE` | Router | 0.2 KB | `isBrowser` |
| `bUESe` | Router | 0.2 KB | `isBrowserBundle`, `getSDKSource` |
| `azRSL` | Router | 0.2 KB | `isElement` |
| `jHXCX` | Router | 0.3 KB | `isInternalException`, `getPossibleEventMessages` |
| `jsp6n` | Router | 0.1 KB | `isMobile` |
| `3UwsN` | Router | 0.2 KB | `isNodeEnv` |
| `jyItS` | Router | 3.7 KB | `isPackedBlobJson`, `BinaryWriter`, `BinaryReader`, `encodePackedBlob`, `decodePackedBlob` |
| `kTItS` | Router | 0.7 KB | `isRateLimited`, `updateRateLimits` |
| `4DmkB` | Router | 0.1 KB | `isSingleItem` |
| `7DXSp` | Router | 0.2 KB | `isStreamedBeforeSendSpanCallback` |
| `jknZI` | Router | 0.5 KB | `isWebGLSupported` |
| `3MeAf` | Router | 0.3 KB | `isWebGPUSupported` |
| `Gdjf7` | Router | 0.1 KB | `isZeroLengthDeletionRange` |
| `477Z2` | Router | 1.1 KB | `KEY_BINDING_ACTION_LABEL_KEYS`, `formatKeyLabel` |
| `jv7bZ` | Router | 1.7 KB | `Line`, `Bar` |
| `aEImn` | Router | 0.3 KB | `loadEnvironmentExtensions` |
| `iEtN5` | Router | 0.1 KB | `LoaderParserPriority` |
| `bDSkF` | Router | 1.1 KB | `LOADING_MESSAGE_INTERVAL_SECONDS`, `pickLoadingMessage` |
| `d9haM` | Router | 0.4 KB | `LOADING_SPINNER_RADIUS_PX`, `LOADING_SPINNER_SIZE_PX`, `pickLoadingSpinnerConfig` |
| `8DJYa` | Router | 0.5 KB | `m` |
| `6vRJX` | Router | 0.7 KB | `makeFetchTransport` |
| `kkdRz` | Router | 1.7 KB | `makeSession`, `updateSession`, `closeSession` |
| `jRMSi` | Router | 0.3 KB | `makeWeakRef`, `derefWeakRef` |
| `dZmDL` | Router | 0.6 KB | `MaskEffectManager` |
| `5tmC8` | Router | 0.2 KB | `matrixPool`, `boundsPool` |
| `kEqoj` | Router | 0.8 KB | `measureMixin` |
| `bVGSo` | Router | 1.7 KB | `MemoryUsageChart` |
| `vNNF0` | Router | 0.3 KB | `merge` |
| `6hNqC` | Router | 0.4 KB | `MonoFilter` |
| `4KYBZ` | Router | 0.2 KB | `multiplyColors` |
| `3N6bV` | Router | 0.2 KB | `multiplyHexColors` |
| `5D3Xs` | Router | 2.9 KB | `muxH264ToMp4` |
| `lCM3s` | Router | 3.5 KB | `name` |
| `NbSCN` | Router | 0.2 KB | `nextPow2`, `isPow2` |
| `2coCi` | Router | 0.1 KB | `NOOP` |
| `eqnHh` | Router | 0.1 KB | `normalizeAngle` |
| `9lDOp` | Router | 0.5 KB | `normalizeStringifyValue` |
| `luMZm` | Router | 0.5 KB | `notifyEventProcessors` |
| `ggvKl` | Router | 0.3 KB | `onRenderMixin` |
| `5OjFb` | Router | 0.1 KB | `orient2d` |
| `htAZp` | Router | 2.0 KB | `orient2d` |
| `1oUdV` | Router | 0.2 KB | `parseSampleRate` |
| `3x62G` | Router | 0.6 KB | `parseUrl`, `stripDataUrlContent` |
| `iDQjg` | Router | 0.7 KB | `Particle` |
| `9F5i8` | Router | 3.0 KB | `ParticleContainer`, `boolean` |
| `l3ImM` | Router | 2.7 KB | `particleData` |
| `8Wq5B` | Router | 0.4 KB | `passingPathPointsTurnBack`, `passingPathPointsLoopRound` |
| `lzfZe` | Router | 4.2 KB | `path`, `\\$&` |
| `aWW4e` | Router | 0.2 KB | `PI_2`, `RAD_TO_DEG`, `DEG_TO_RAD` |
| `5Xsoh` | Router | 0.5 KB | `Pool` |
| `g1WRa` | Router | 2.9 KB | `prepareEvent`, `parseEventHintOrCaptureContext`, `level` |
| `9NvM5` | Router | 0.9 KB | `read`, `write` |
| `33PVi` | Router | 0.2 KB | `removeItems` |
| `ftyd4` | Router | 0.3 KB | `removeStructAndGroupDuplicates` |
| `1pFbO` | Router | 4.8 KB | `RenderGroup` |
| `dEj2A` | Router | 0.3 KB | `renderTabularDigits` |
| `bVI8k` | Router | 0.2 KB | `RenderTexture` |
| `kZ6Rz` | Router | 0.2 KB | `renderToStaticMarkup` |
| `1SbdP` | Router | 1.3 KB | `resolveDataCollectionOptions` |
| `cEElu` | Router | 1.0 KB | `resolvedSyncPromise`, `rejectedSyncPromise` |
| `3ma0f` | Router | 7.2 KB | `resolveLastAllowedLocator`, `getEligibleWorkingEndForSwitchHint`, `getSwitchDirectionTowardFurtherAllowed`, `lastAllowedEndIsDestination`, `computeLastPointsBeforeSwitchNeeded` |
| `8kCsw` | Router | 4.9 KB | `Resolver` |
| `4RhIe` | Router | 1.0 KB | `ReverbFilter` |
| `9ad7k` | Router | 1.3 KB | `roundedShapeArc`, `roundedShapeQuadraticCurve` |
| `kSpdC` | Router | 0.6 KB | `roundPixelsBit`, `roundPixelsBitGl` |
| `g3zzK` | Router | 0.1 KB | `runOnce` |
| `iJiq0` | Router | 4.5 KB | `SAB_POOL_IMPLIED_CITY_LEVEL`, `collectSabPoolSaturations`, `formatSabPoolSaturationPercent`, `formatSabPoolImpliedSaturationPercent`, `formatSabPoolSaturationCount`, `sortSabPoolSaturationsByImpliedPercentDescending`, `getSabPoolSaturationTone` |
| `lmNXi` | Router | 0.3 KB | `safeSetSpanJSONAttributes` |
| `9BlRo` | Router | 0.1 KB | `safeUnref` |
| `fiChX` | Router | 0.5 KB | `SCALE_MODES` |
| `iP2qP` | Router | 0.8 KB | `scopeContextsToSpanAttributes` |
| `1wsN3` | Router | 0.1 KB | `SDK_VERSION` |
| `ckQ30` | Router | 1.0 KB | `SelectionBrackets` |
| `yQUXg` | Router | 1.4 KB | `SEMANTIC_ATTRIBUTE_SENTRY_SOURCE`, `SEMANTIC_ATTRIBUTE_SENTRY_SAMPLE_RATE`, `SEMANTIC_ATTRIBUTE_SENTRY_PREVIOUS_TRACE_SAMPLE_RATE`, `SEMANTIC_ATTRIBUTE_SENTRY_OP`, `SEMANTIC_ATTRIBUTE_SENTRY_ORIGIN`, `SEMANTIC_ATTRIBUTE_SENTRY_STATUS_MESSAGE`, `SEMANTIC_ATTRIBUTE_SENTRY_RELEASE`, `SEMANTIC_ATTRIBUTE_SENTRY_ENVIRONMENT` *(+10 more)* |
| `fY98h` | Router | 1.5 KB | `SENTRY_XHR_DATA_KEY`, `addXhrInstrumentationHandler` |
| `8rq10` | Router | 0.7 KB | `serializeAttributes` |
| `i6EyZ` | Router | 8.2 KB | `serializeParallelStores`, `registerParallelStoreRoundTripCommand` |
| `8SjbK` | Router | 0.1 KB | `setInstance`, `getInstance` |
| `lDHat` | Router | 1.6 KB | `setMemoryHeartbeatEnabled`, `setMemoryHeartbeatGameInfoProvider` |
| `csCsi` | Router | 1.7 KB | `setNormalizeStringifier`, `normalize`, `normalizeToSize`, `stringifyValue` |
| `aUAMu` | Router | 0.3 KB | `setProgramName`, `-` |
| `oQmNJ` | Router | 0.1 KB | `SEVERITY_TEXT_TO_SEVERITY_NUMBER` |
| `9wBpJ` | Router | 0.2 KB | `severityLevelFromString` |
| `ein11` | Router | 4.5 KB | `ShapePath` |
| `fjmG5` | Router | 0.4 KB | `shouldFilterDataKey` |
| `lyUuV` | Router | 1.1 KB | `shouldIgnoreSpan`, `reparentChildSpans` |
| `82jXu` | Router | 0.5 KB | `sortMixin` |
| `02dIh` | Router | 0.1 KB | `SPAN_STATUS_UNSET`, `SPAN_STATUS_OK` |
| `iAX8i` | Router | 0.2 KB | `spanIsNonRecordingSpan` |
| `7d49r` | Router | 0.5 KB | `spanJsonToSerializedStreamedSpan` |
| `8PDkK` | Router | 1.9 KB | `spritesheetAsset` |
| `4sAiw` | Router | 0.2 KB | `squaredDistanceToLineSegment` |
| `jXXId` | Router | 0.6 KB | `StencilMask` |
| `blNAr` | Router | 0.6 KB | `StereoFilter` |
| `isoYc` | Router | 0.4 KB | `StreamFilter` |
| `500fb` | Router | 0.1 KB | `stripVersion` |
| `bTVkn` | Router | 0.8 KB | `subtractWorldPolygonsFromFlatPolygon` |
| `gUz2O` | Router | 0.9 KB | `supportsHistory`, `isNativeFunction`, `supportsNativeFetch` |
| `gtbjr` | Router | 0.6 KB | `SystemRunner` |
| `cgKuV` | Router | 0.6 KB | `TelephoneFilter` |
| `1S1mt` | Router | 2.0 KB | `TeleportHomeReason`, `TELEPORT_HOME_REASON_LABELS` |
| `gc0ip` | Router | 0.4 KB | `Text` |
| `eKNW7` | Router | 5.7 KB | `TextStyle`, `color` |
| `4J7WL` | Router | 2.8 KB | `Ticker` |
| `bJH8Y` | Router | 0.7 KB | `TickerListener` |
| `error` | Boot | 14.1 KB | `title`, `undefined` |
| `kuxul` | Router | 1.3 KB | `toByteArray`, `fromByteArray` |
| `6mQKv` | Router | 1.2 KB | `toFillStyle`, `toStrokeStyle` |
| `g5iYs` | Router | 0.5 KB | `toLocalGlobalMixin` |
| `bCcpU` | Router | 9.4 KB | `TopRightCityLevelObjectives`, `overall` |
| `2j6ba` | Router | 2.4 KB | `TopRightFpsDisplay` |
| `2VO6n` | Router | 2.1 KB | `TopRightPauseControl` |
| `66Zvl` | Router | 0.7 KB | `TopVramDisplay` |
| `4H7Y8` | Router | 3.4 KB | `TRACE_FLAG_NONE`, `spanToJSON`, `spanToTraceContext`, `spanIsSampled`, `spanToStreamedSpanJSON`, `INTERNAL_getSegmentSpan`, `streamedSpanJsonToSerializedSpan`, `getRootSpan` *(+2 more)* |
| `9Co9Q` | Router | 0.3 KB | `transformVertices` |
| `2E1jb` | Router | 0.3 KB | `triangulateWithHoles` |
| `e9PtR` | Router | 1.0 KB | `truncate`, `snipLine`, `safeJoin`, `isMatchingPattern`, `stringMatchesSomePattern` |
| `aGJhg` | Router | 0.1 KB | `uid` |
| `d3qzI` | Router | 0.3 KB | `UIWindow` |
| `dn5B6` | Router | 1.4 KB | `UNKNOWN_FUNCTION`, `createStackParser`, `stackParserFromStackParserOptions`, `getFunctionName`, `getFramesFromEvent`, `normalizeStackTracePath`, `$1` |
| `eicwU` | Router | 9.0 KB | `UPDATE_COLOR`, `UPDATE_BLEND`, `UPDATE_VISIBLE`, `Container` |
| `cQMLP` | Router | 0.2 KB | `UPDATE_PRIORITY` |
| `3gpnX` | Router | 1.8 KB | `updateFirstPointConstructionGuides` |
| `aleOw` | Router | 2.5 KB | `updateGridPlacementConstructionGuides`, `removeGridPlacementConstructionGuides` |
| `f8J9J` | Router | 0.3 KB | `updateQuadBounds` |
| `jiSTs` | Router | 2.0 KB | `updateRectangleDeleteConstructionGuides`, `removeRectangleDeleteConstructionGuides` |
| `iqbCa` | Router | 0.9 KB | `useHasSwitchedDeleteShape`, `DeleteShapeHintArrow` |
| `7eWmQ` | Router | 1.3 KB | `uuid4`, `getEventDescription`, `addExceptionTypeValue`, `addExceptionMechanism`, `checkOrSetAlreadyCaught` |
| `kXq8E` | Router | 0.7 KB | `v8_0_0`, `v8_3_4`, `deprecation` |
| `7hfrt` | Router | 0.1 KB | `VERSION` |
| `jOJh1` | Router | 2.5 KB | `vertexGPUTemplate`, `fragmentGPUTemplate`, `vertexGlTemplate`, `fragmentGlTemplate` |
| `hNatJ` | Router | 5.4 KB | `VideoSource` |
| `aaUE3` | Router | 1.4 KB | `ViewableBuffer` |
| `b9FQU` | Router | 1.1 KB | `ViewContainer` |
| `04HVl` | Router | 2.0 KB | `walkForwardOnlyFromLocator`, `walkBackwardOnlyFromLocator` |
| `hUCK4` | Router | 0.2 KB | `warn` |
| `adZrY` | Router | 1.7 KB | `watchWebglContextLoss`, `probeWebglAvailability` |
| `1UT3H` | Router | 0.5 KB | `whenIdleOrHidden` |
| `7l8tc` | Router | 0.1 KB | `WINDOW` |
| `cYCuw` | Router | 0.4 KB | `withRandomSafeContext`, `safeMathRandom`, `safeDateNow` |
| `d3K9J` | Router | 333.1 KB | `world` |
| `6LbXO` | Router | 0.6 KB | `WorldLoadingSpinner` |
| `5GJyS` | Router | 0.2 KB | `yieldToBrowser` |
