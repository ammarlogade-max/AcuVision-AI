import { EventEmitter } from 'events';

export type EventTopic =
  | 'STREAM_CONNECTED'
  | 'STREAM_DISCONNECTED'
  | 'DETECTION_PROCESSED'
  | 'TRACK_STATE_CHANGED'
  | 'SECURITY_RULE_TRIGGERED'
  | 'EVIDENCE_CAPTURED'
  | 'ALERT_DISPATCHED'
  | 'SCALE_BENCHMARK_EXECUTED';

export interface SecurityEvent<T = any> {
  id: string;
  topic: EventTopic;
  timestamp: string;
  source: string;
  tenantId: string;
  siteId?: string;
  cameraId?: string;
  payload: T;
}

export type EventSubscriber = (event: SecurityEvent) => void | Promise<void>;

/**
 * Phase Z28: Distributed Event Bus Abstraction
 * High-throughput asynchronous message bus separating AI workers
 * from databases, push dispatchers, and audit loggers.
 */
export class DistributedEventBus {
  private emitter = new EventEmitter();
  private eventHistory: SecurityEvent[] = [];
  private totalPublishedCount = 0;

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  public publish<T = any>(topic: EventTopic, payload: T, metadata: { source: string; tenantId: string; siteId?: string; cameraId?: string }): SecurityEvent<T> {
    const event: SecurityEvent<T> = {
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      topic,
      timestamp: new Date().toISOString(),
      source: metadata.source,
      tenantId: metadata.tenantId,
      siteId: metadata.siteId,
      cameraId: metadata.cameraId,
      payload,
    };

    this.totalPublishedCount++;
    this.eventHistory.unshift(event);
    if (this.eventHistory.length > 200) this.eventHistory.pop();

    // Asynchronously dispatch to subscribers without blocking the publisher
    setImmediate(() => {
      this.emitter.emit(topic, event);
      this.emitter.emit('*', event);
    });

    return event;
  }

  public subscribe(topic: EventTopic | '*', subscriber: EventSubscriber): () => void {
    this.emitter.on(topic, subscriber);
    return () => this.emitter.off(topic, subscriber);
  }

  public getEventHistory(limit: number = 30): SecurityEvent[] {
    return this.eventHistory.slice(0, limit);
  }

  public getBusTelemetry() {
    return {
      totalPublishedCount: this.totalPublishedCount,
      activeSubscribers: this.emitter.eventNames().length,
      historyDepth: this.eventHistory.length,
      status: 'nominal',
    };
  }
}

export const eventBus = new DistributedEventBus();
