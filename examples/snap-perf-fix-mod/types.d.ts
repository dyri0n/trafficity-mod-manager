export {};

declare global {
    interface TrafficityServices {
        snapPerf: {
            clearCache(): void;
            getStats(): Record<string, number>;
            resetStats(): void;
        };
    }
}
