import { Capacitor, registerPlugin } from '@capacitor/core';

export interface ExternalBackupStatus {
  configured: boolean;
  folder: string;
  lastSavedAt: string;
  lastFile: string;
  lastDataHash: string;
  lastRecords?: number;
  lastError: string;
}

export interface ExternalBackupFile { id: string; name: string; modifiedAt: number; size: number }

interface ExternalBackupPlugin {
  listBackups(): Promise<{files: ExternalBackupFile[]}>;
  readBackup(options: {id: string}): Promise<{content: string}>;
  getStatus(): Promise<ExternalBackupStatus>;
  chooseFolder(): Promise<ExternalBackupStatus & { cancelled: boolean }>;
  disable(): Promise<ExternalBackupStatus>;
  writeBackup(options: {
    filename: string;
    content: string;
    createdAt: string;
    dataHash: string;
    records: number;
  }): Promise<ExternalBackupStatus>;
}

export const externalBackup = registerPlugin<ExternalBackupPlugin>('ExternalBackup');
export const hasExternalBackup = () => Capacitor.getPlatform() === 'android';
