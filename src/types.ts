export interface BotMeta {
  id: string;
  name: string;
  nodeVersion: string;
  entryPoint: string;
  createdAt: string;
  pairingMode: 'qr' | 'code' | null;
  pairingPhoneNumber?: string;
  description?: string;
}

export type BotStatus = 'running' | 'stopped' | 'crashing' | 'installing' | 'offline';

export interface Bot extends BotMeta {
  status: BotStatus;
  pid?: number;
  memory?: number; // in MB
  cpu?: number; // in %
  uptime?: string;
}

export interface FileItem {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
}

export interface ConsoleLine {
  text: string;
  type: 'stdout' | 'stderr' | 'system';
  timestamp: string;
}
