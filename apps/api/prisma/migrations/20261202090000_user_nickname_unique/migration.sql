-- 昵称唯一：SQLite 唯一索引允许多个 NULL，存量无昵称用户不受影响
CREATE UNIQUE INDEX "users_nickname_key" ON "users"("nickname");
