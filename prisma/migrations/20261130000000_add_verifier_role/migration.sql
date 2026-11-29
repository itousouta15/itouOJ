-- AlterTable
ALTER TABLE "BugReport" ADD COLUMN "verifierNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "BugReport" ADD COLUMN "verifierId" TEXT;

-- CreateTable
CREATE TABLE "TestCaseChangeRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "problemId" INTEGER NOT NULL,
    "authorId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT NOT NULL,
    "proposed" TEXT NOT NULL,
    "baseSignature" TEXT NOT NULL,
    "adminNote" TEXT NOT NULL DEFAULT '',
    "reviewedById" TEXT,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TestCaseChangeRequest_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestCaseChangeRequest_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TestCaseChangeRequest_status_createdAt_idx" ON "TestCaseChangeRequest"("status", "createdAt");
CREATE INDEX "TestCaseChangeRequest_problemId_status_idx" ON "TestCaseChangeRequest"("problemId", "status");
CREATE INDEX "TestCaseChangeRequest_authorId_createdAt_idx" ON "TestCaseChangeRequest"("authorId", "createdAt");
