-- Самостоятельная регистрация участников по открытой ссылке чемпионата.
-- Организатор может выключить её и заводить участников только сам.
alter table championships add column self_registration boolean not null default true;
