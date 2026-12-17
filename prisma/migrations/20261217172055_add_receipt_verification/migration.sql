-- CreateTable
CREATE TABLE "ReceiptVerification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT,
    "fileName" TEXT,
    "fileUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'awaiting_upload',
    "financialStatus" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "ReceiptVerification_shop_status_idx" ON "ReceiptVerification"("shop", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptVerification_shop_orderId_key" ON "ReceiptVerification"("shop", "orderId");
