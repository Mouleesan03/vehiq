/** Backup file format (shared by server and phone). */

export const BACKUP_VERSION = 1;

export type BackupVehicle = {
  vehicleNumber: string;
  displayNumber: string;
  vehicleType: string;
  customerName: string;
  phone: string;
  model: string | null;
  notes: string | null;
  createdAt: string;
};

export type BackupJob = {
  id: string;
  vehicleNumber: string;
  work: string;
  amount: number | null;
  km: number | null;
  status: string;
  createdAt: string;
  readyAt: string | null;
  doneAt: string | null;
};

export type Backup = {
  app: "vehiq";
  version: number;
  shop: string;
  createdAt: string;
  vehicles: BackupVehicle[];
  jobs: BackupJob[];
};
