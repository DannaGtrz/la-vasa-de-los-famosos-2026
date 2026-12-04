import { EventEmitter } from "node:events";

export interface RealtimeBusEvents {
  "public:poll-changed": {
    pollId: string | null;
    reason: string;
    at: string;
  };
  "admin:results-updated": {
    pollId: string;
    reason: string;
    at: string;
  };
}

class VasadaRealtimeBus extends EventEmitter {
  emitEvent<K extends keyof RealtimeBusEvents>(
    event: K,
    payload: RealtimeBusEvents[K]
  ) {
    this.emit(event, payload);
  }

  onEvent<K extends keyof RealtimeBusEvents>(
    event: K,
    listener: (payload: RealtimeBusEvents[K]) => void
  ) {
    this.on(event, listener);
    return () => {
      this.off(event, listener);
    };
  }
}

const globalForBus = globalThis as unknown as {
  __vasadaBus?: VasadaRealtimeBus;
};

export function getRealtimeBus(): VasadaRealtimeBus {
  if (!globalForBus.__vasadaBus) {
    const bus = new VasadaRealtimeBus();
    bus.setMaxListeners(2000);
    globalForBus.__vasadaBus = bus;
  }
  return globalForBus.__vasadaBus;
}
