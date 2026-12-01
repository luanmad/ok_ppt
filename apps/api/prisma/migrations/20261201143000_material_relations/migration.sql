-- Word 与配套 PPT 的关联：Word 记录写入 related_id，指向同目录同名的 PPT
ALTER TABLE "materials" ADD COLUMN "related_id" INTEGER REFERENCES "materials"("id") ON DELETE SET NULL;
CREATE INDEX "materials_related_id_idx" ON "materials"("related_id");
