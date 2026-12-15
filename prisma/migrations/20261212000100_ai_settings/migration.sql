-- CreateTable
CREATE TABLE "AiSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY,
    "anthropicKey" TEXT,
    "openaiKey" TEXT,
    "defaultModel" TEXT,
    "updatedById" TEXT,
    "updatedAt" DATETIME NOT NULL
);
