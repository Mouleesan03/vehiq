-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('IN_SHOP', 'READY', 'DONE');

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "vehicleNumber" TEXT NOT NULL,
    "work" TEXT NOT NULL,
    "amount" INTEGER,
    "km" INTEGER,
    "status" "JobStatus" NOT NULL DEFAULT 'IN_SHOP',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "readyAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Job_status_idx" ON "Job"("status");

-- CreateIndex
CREATE INDEX "Job_vehicleNumber_createdAt_idx" ON "Job"("vehicleNumber", "createdAt");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_vehicleNumber_fkey" FOREIGN KEY ("vehicleNumber") REFERENCES "Vehicle"("vehicleNumber") ON DELETE CASCADE ON UPDATE CASCADE;
