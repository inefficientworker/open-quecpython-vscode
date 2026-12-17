export type QuectelPortRole = 'repl' | 'at' | 'diag' | 'modem' | 'uart' | 'unknown';

export type PortRole = 'repl' | 'at';

export interface RememberedSerialPort {
  path: string;
  vendorId?: string;
  productId?: string;
  serialNumber?: string;
}

export interface SerialPortInfo {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
  pnpId?: string;
  locationId?: string;
  vendorId?: string;
  productId?: string;
  friendlyName?: string;
}

export interface ClassifiedSerialPort {
  info: SerialPortInfo;
  isQuectel: boolean;
  isKnownUsbUart: boolean;
  vendorName?: string;
  moduleName?: string;
  interfaceNumber?: string;
  roleHint: QuectelPortRole;
  roleConfidence: 'high' | 'medium' | 'low';
  roleLabel: string;
  deviceGroupKey: string;
}

export interface PortOpenOptions {
  path: string;
  baudRate: number;
  dataBits?: 5 | 6 | 7 | 8;
  stopBits?: 1 | 1.5 | 2;
  parity?: 'none' | 'even' | 'odd' | 'mark' | 'space';
  rtscts?: boolean;
  dtr?: boolean;
  rts?: boolean;
}

export interface SerialTransport {
  readonly path: string;
  readonly isOpen: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  write(data: string | Uint8Array): Promise<void>;
  setSignals?(signals: { dtr?: boolean; rts?: boolean }): Promise<void>;
  onData(listener: (chunk: Uint8Array) => void): () => void;
  onError(listener: (err: Error) => void): () => void;
  onClose(listener: () => void): () => void;
}

export type ReplMode = 'auto' | 'raw' | 'friendly';
export type ActiveReplMode = 'raw' | 'friendly';

export interface ReplExecutionResult {
  stdout: string;
  stderr: string;
  success: boolean;
  modeUsed: ActiveReplMode;
}

export interface DeviceFileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
}

export interface TransferProgress {
  bytesTransferred: number;
  totalBytes?: number;
  percent?: number;
}

export interface AtCommandPreset {
  command: string;
  label: string;
  description: string;
}

export interface AtCommandResponse {
  command: string;
  lines: string[];
  raw: string;
  status: 'OK' | 'ERROR' | 'TIMEOUT';
  errorCode?: string;
}

export type SyncActionType = 'mkdir' | 'upload';

export interface SyncPlanItem {
  type: SyncActionType;
  localPath?: string;
  remotePath: string;
  relativePath: string;
  size?: number;
}

export interface SyncPlan {
  localRoot: string;
  remoteRoot: string;
  items: SyncPlanItem[];
  totalFiles: number;
  totalDirs: number;
  totalBytes: number;
  ignoredCount: number;
}
