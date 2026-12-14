-- Agrega la columna cifrada del salario. El salario en texto plano
-- (empleados.salario) se deja intacto por ahora para no romper el deploy
-- actual en producción; se elimina en una migración posterior, una vez el
-- código que lee/escribe empleados.salario_enc esté desplegado.
alter table empleados add column if not exists salario_enc text;
