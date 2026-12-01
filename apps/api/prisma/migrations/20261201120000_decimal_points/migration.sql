/*
  Warnings:

  - You are about to alter the column `point_cost` on the `download_logs` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.
  - You are about to alter the column `amount` on the `point_transactions` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.
  - You are about to alter the column `balance_after` on the `point_transactions` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.
  - You are about to alter the column `points` on the `users` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_download_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER NOT NULL,
    "material_id" INTEGER NOT NULL,
    "point_cost" REAL NOT NULL DEFAULT 0,
    "ip" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "download_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "download_logs_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_download_logs" ("created_at", "id", "ip", "material_id", "point_cost", "user_id") SELECT "created_at", "id", "ip", "material_id", "point_cost", "user_id" FROM "download_logs";
DROP TABLE "download_logs";
ALTER TABLE "new_download_logs" RENAME TO "download_logs";
CREATE INDEX "download_logs_user_id_created_at_idx" ON "download_logs"("user_id", "created_at");
CREATE TABLE "new_point_transactions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "balance_after" REAL NOT NULL,
    "ref_type" TEXT,
    "ref_id" TEXT,
    "note" TEXT,
    "operator_id" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "point_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_point_transactions" ("amount", "balance_after", "created_at", "id", "note", "operator_id", "ref_id", "ref_type", "type", "user_id") SELECT "amount", "balance_after", "created_at", "id", "note", "operator_id", "ref_id", "ref_type", "type", "user_id" FROM "point_transactions";
DROP TABLE "point_transactions";
ALTER TABLE "new_point_transactions" RENAME TO "point_transactions";
CREATE INDEX "point_transactions_user_id_created_at_idx" ON "point_transactions"("user_id", "created_at");
CREATE TABLE "new_users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "password_hash" TEXT NOT NULL,
    "nickname" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "vip_expire_at" DATETIME,
    "download_disabled" BOOLEAN NOT NULL DEFAULT false,
    "download_disabled_reason" TEXT,
    "download_disabled_at" DATETIME,
    "points" REAL NOT NULL DEFAULT 0,
    "referral_code" TEXT,
    "invited_by" INTEGER,
    "invited_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_login_at" DATETIME,
    CONSTRAINT "users_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_users" ("created_at", "download_disabled", "download_disabled_at", "download_disabled_reason", "email", "id", "invited_at", "invited_by", "last_login_at", "nickname", "password_hash", "phone", "points", "referral_code", "status", "vip_expire_at") SELECT "created_at", "download_disabled", "download_disabled_at", "download_disabled_reason", "email", "id", "invited_at", "invited_by", "last_login_at", "nickname", "password_hash", "phone", "points", "referral_code", "status", "vip_expire_at" FROM "users";
DROP TABLE "users";
ALTER TABLE "new_users" RENAME TO "users";
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
