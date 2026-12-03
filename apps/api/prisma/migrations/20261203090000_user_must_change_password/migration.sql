-- 超管初始密码只允许留在 .env 用于首次初始化，入库后必须强制改密
-- 1) 新增标记列：默认 false，不影响普通存量用户
ALTER TABLE "users" ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;

-- 2) 存量超级管理员全部标记为需改密（当前 .env 中的初始密码不能再长期使用）
UPDATE "users"
SET "must_change_password" = true
WHERE "id" IN (
  SELECT ur."user_id"
  FROM "user_roles" ur
  JOIN "roles" r ON r."id" = ur."role_id"
  WHERE r."code" = 'SUPER_ADMIN'
);
