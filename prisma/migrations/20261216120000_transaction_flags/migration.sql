-- CreateEnum
CREATE TYPE "FlagColor" AS ENUM ('RED', 'ORANGE', 'AMBER', 'GREEN', 'TEAL', 'BLUE', 'VIOLET', 'PINK');

-- CreateTable
CREATE TABLE "Flag" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "color" "FlagColor" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Flag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionFlag" (
    "transactionId" TEXT NOT NULL,
    "flagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionFlag_pkey" PRIMARY KEY ("transactionId","flagId")
);

-- CreateTable
CREATE TABLE "HiddenFlag" (
    "userId" TEXT NOT NULL,
    "flagId" TEXT NOT NULL,

    CONSTRAINT "HiddenFlag_pkey" PRIMARY KEY ("userId","flagId")
);

-- CreateIndex
CREATE INDEX "Flag_userId_idx" ON "Flag"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Flag_userId_name_key" ON "Flag"("userId", "name");

-- CreateIndex
CREATE INDEX "TransactionFlag_flagId_idx" ON "TransactionFlag"("flagId");

-- AddForeignKey
ALTER TABLE "TransactionFlag" ADD CONSTRAINT "TransactionFlag_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionFlag" ADD CONSTRAINT "TransactionFlag_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "Flag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HiddenFlag" ADD CONSTRAINT "HiddenFlag_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "Flag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Marcas predefinidas (globales, userId null). Mismos ids que en prisma/seed.ts.
INSERT INTO "Flag" ("id", "userId", "name", "color") VALUES
    ('flag_importante', NULL, 'Importante', 'RED'),
    ('flag_revisar', NULL, 'Revisar', 'AMBER'),
    ('flag_deuda', NULL, 'Deuda', 'ORANGE'),
    ('flag_prestamo', NULL, 'Préstamo', 'VIOLET'),
    ('flag_me_deben', NULL, 'Me deben', 'GREEN'),
    ('flag_por_cobrar', NULL, 'Por cobrar', 'TEAL'),
    ('flag_reembolsable', NULL, 'Reembolsable', 'BLUE'),
    ('flag_compartido', NULL, 'Compartido', 'PINK')
ON CONFLICT ("id") DO NOTHING;
