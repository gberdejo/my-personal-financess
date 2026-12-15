-- La deuda del estado de cuenta se corrige por moneda: la de soles puede quedar
-- vacía (se usa el estimado) cuando solo se ingresa la de dólares.
ALTER TABLE "CardStatement" ALTER COLUMN "amount" DROP NOT NULL;
