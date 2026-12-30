# Cuentas e historial de FLSHD

1. El proyecto de la URL de src/supabase-config.js debe estar activo. Si está pausado, reanúdalo en el panel. Si se alcanzó la cuota gratuita, libera un hueco en la cuenta propietaria antes de reanudarlo. El SQL no reactiva proyectos.
2. En Authentication, verifica que se admiten registros y que el proveedor Email está habilitado. Configura en URL Configuration la URL del sitio y la redirección permitida exacta https://laurasinu2.github.io/FLSHD/ . Conserva la confirmación de correo. El enlace verifica el correo y la app pide iniciar sesión manualmente.
3. En el editor SQL, si ya ejecutaste la recuperación y existen flshd_records y flshd_put_record, basta con migrations/002_attempts.sql. Para un proyecto vacío ejecuta primero migrations/001_accounts.sql. La segunda migración debe devolver true, false, true. No edites auth.users ni incluyas claves secretas en el cliente.
4. Si hay registros previos, comprueba los permisos sin listar datos personales.

```sql
select to_regclass('public.flshd_records') as progreso,
       to_regclass('public.flshd_attempts') as historial,
       to_regprocedure('public.flshd_put_record(uuid,text,text,jsonb,timestamptz)') as guardar;
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public' and tablename in ('flshd_attempts','flshd_records');
```

5. Verifica desde dos sesiones independientes que una cuenta solo lee sus propios datos. Comprueba el registro con un correo propio, la confirmación, el acceso, la sincronización y el cierre. En un navegador compartido, importa únicamente tus datos del modo invitado. El historial recoge los intentos terminados desde la versión 23. Se descargan los últimos 50 y se muestran los últimos 10. En las pruebas de cofre el primer error termina el intento y la nota refleja los aciertos sobre el total previsto. Las notas son de autoaprendizaje y proceden del cliente.
