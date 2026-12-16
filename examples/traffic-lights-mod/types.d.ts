export {};

declare global {
    interface TrafficityServices {
        trafficLights: {
            getSyncLinks(): Array<{
                id: string;
                sourceIntersectionId: number;
                sourcePhaseId: number;
                targetIntersectionId: number;
                targetPhaseId: number;
                offsetSeconds: number;
                enabled: boolean;
            }>;
            addSyncLink(link: {
                sourceIntersectionId: number;
                sourcePhaseId: number;
                targetIntersectionId: number;
                targetPhaseId: number;
                offsetSeconds: number;
                enabled?: boolean;
            }): unknown;
            removeSyncLink(id: string): void;
            toggleSingleTurn: unknown;
        };
    }
}
