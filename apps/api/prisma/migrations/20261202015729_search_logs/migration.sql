-- CreateTable
CREATE TABLE "search_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "keyword" TEXT NOT NULL,
    "user_id" INTEGER,
    "ip" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_materials" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category_id" INTEGER NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "ext" TEXT NOT NULL,
    "page_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'enabled',
    "download_count" INTEGER NOT NULL DEFAULT 0,
    "preview_count" INTEGER NOT NULL DEFAULT 0,
    "original_title" TEXT,
    "source_rel_path" TEXT,
    "major" TEXT,
    "related_id" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "materials_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "materials_related_id_fkey" FOREIGN KEY ("related_id") REFERENCES "materials" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_materials" ("category_id", "code", "created_at", "download_count", "ext", "file_key", "file_size", "id", "major", "original_title", "page_count", "preview_count", "related_id", "source_rel_path", "status", "title", "updated_at") SELECT "category_id", "code", "created_at", "download_count", "ext", "file_key", "file_size", "id", "major", "original_title", "page_count", "preview_count", "related_id", "source_rel_path", "status", "title", "updated_at" FROM "materials";
DROP TABLE "materials";
ALTER TABLE "new_materials" RENAME TO "materials";
CREATE UNIQUE INDEX "materials_code_key" ON "materials"("code");
CREATE INDEX "materials_category_id_idx" ON "materials"("category_id");
CREATE INDEX "materials_status_idx" ON "materials"("status");
CREATE INDEX "materials_related_id_idx" ON "materials"("related_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "search_logs_keyword_idx" ON "search_logs"("keyword");

-- CreateIndex
CREATE INDEX "search_logs_created_at_idx" ON "search_logs"("created_at");
