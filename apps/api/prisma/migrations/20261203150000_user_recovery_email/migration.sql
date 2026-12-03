-- 超管/用户找回密码备用邮箱
ALTER TABLE "users" ADD COLUMN "recovery_email" TEXT;
CREATE UNIQUE INDEX "users_recovery_email_key" ON "users"("recovery_email");
