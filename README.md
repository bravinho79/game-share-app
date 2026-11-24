# GameShare – Firebase (invitaciones y aprobación manual)

GameShare incluye biblioteca compartida, portadas RAWG (clave opcional), fechas de préstamo y devolución, avisos humorísticos, chat global, perfiles, reto de multiplicación diario con 10 puntos verificados en servidor, clasificación y administración. La cuenta se activa **mediante un código personal de un solo uso o mediante aprobación manual del creador**. Iniciar sesión con Google por sí solo no permite entrar.

## Instalación (obligatoria antes de publicar)

1. Crea el proyecto en https://console.firebase.google.com/ y registra una app web en Configuración del proyecto → Tus aplicaciones. Copia los valores de `firebaseConfig` a `firebase-config.js`.
2. En Authentication → Sign-in method activa **Google**; autoriza el dominio donde publiques.
3. En Authentication → Users obtén el **UID exacto** de tu cuenta Google (puedes iniciar sesión primero en la app para que aparezca en el listado). Copia ese UID en **DOS sitios**: `creatorUid` en `firebase-config.js` y `REEMPLAZA_CON_TU_UID` en `firestore.rules`. **No uses tu correo como UID**. El nombre visible no da permisos de administración.
4. Crea Cloud Firestore y publica el contenido de `firestore.rules` desde la pestaña Reglas. Nunca uses reglas de prueba abiertas en producción.
5. Para evitar trampas en los puntos, hay **Cloud Functions** obligatorias. Su despliegue puede requerir el plan **Blaze (facturación habilitada)**, aunque el uso bajo puede quedar dentro de cuotas gratuitas. Revisa los costes y alertas de presupuesto antes de activarlo.
6. Instala Node.js y Firebase CLI. Desde la carpeta del proyecto, establece una clave secreta aleatoria privada de al menos 32 caracteres para el reto (no la incluyas en `firebase-config.js` ni la compartas):

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase functions:secrets:set GAMESHARE_PUZZLE_SECRET
```

Después despliega las reglas y las funciones:

```bash
firebase deploy --only hosting,firestore:rules,functions
```

Obtendrás una URL de Firebase Hosting como `https://TU_PROYECTO.web.app`.

## Activación

- **Por código:** el creador entra en Panel del creador → Crear código, copia la secuencia de 32 caracteres y la comparte con un amigo. El amigo inicia sesión con Google, introduce su código y queda activado. La creación de perfil y el uso de código se guardan en una transacción; no se puede reutilizar el mismo código.
- **Sin código:** un amigo inicia sesión y queda «Pendiente». El creador ve su solicitud en Panel del creador → Solicitudes pendientes → Activar. El usuario entra sin código cuando el panel aprueba su cuenta.
- El creador puede desactivar/reactivar cuentas, revocar códigos sin utilizar, editar juegos y borrar mensajes. **Si la cuenta se desactiva, las reglas de Firestore le impiden acceder a contenido privado.**
- El creador debe configurar el UID antes de usar el panel. Si cambias el UID, actualiza **ambos** archivos y vuelve a desplegar las reglas.

## Importante

- **Los puntos se verifican en Cloud Functions**, utilizando el día UTC del servidor, el UID autenticado y una clave secreta. Un usuario no puede subir puntos desde Firestore o la consola del navegador. Es obligatorio desplegar las funciones: de lo contrario, el reto diario no funcionará. No permite apostar ni canjear por dinero.
- El sistema de duelos entre dos solicitantes **todavía no está implementado**; el reto diario sí. La persona propietaria del juego sigue decidiendo a quién se lo presta.
- RAWG exige tu propia clave API, introducida en el buscador. Las portadas por archivo se convierten en base64; para imágenes grandes es necesario Firebase Storage (mejor reducirlas antes de subir).
- Los préstamos se registran manualmente por el propietario; la devolución se confirma manualmente. No hay pagos ni apuestas.
- El chat es visible solo para cuentas activadas. El administrador puede borrar mensajes; no hay filtros anti-spam avanzados.
- **No abras** `index.html` con `file://`. Usa Firebase Hosting o un servidor HTTPS/localhost.
- Este proyecto es una base funcional, pero no se ha probado aquí contra tu Firebase real. Antes de compartirlo, prueba un usuario invitado y otro aprobado manualmente.

## Seguridad y consola de Google

- Abrir las herramientas de desarrollo del navegador es inevitable; **no otorga permisos**. Las reglas de Firestore bloquean escrituras de puntos, salvo las del UID administrador. El servidor valida cada respuesta y permite un premio diario por usuario.
- **Google Cloud/Firebase Console** es otra cosa: controla el proyecto. No invites a tus amigos como colaboradores de IAM ni compartas tu cuenta; activa la verificación en dos pasos. Solo administradores del proyecto deben tener acceso.
- Configura el **UID del creador** en reglas y web; cambia `REEMPLAZA_CON_TU_UID` antes de publicar. No uses reglas de prueba. La función del servidor usa Admin SDK y debe mantenerse bajo tu control.
- Una sesión autenticada puede llamar a la función para intentarlo, pero no adjudicarse puntos arbitrarios. Para reducir abuso automatizado, más adelante puedes activar Firebase App Check, imponer límites de uso y revisar cuotas; no es una protección total.
- Las reglas no impiden falsificar datos dentro de campos permitidos (p. ej., nombre visible). Este paquete cierra específicamente la modificación directa de puntos y recompensas.


## Novedades de esta versión
- Navegación por pestañas: biblioteca, mis juegos, chat, puntos, mi cuenta y administración.
- Fotos de perfil JPG/PNG/WebP desde el dispositivo: recorte cuadrado y compresión WebP a 160 px, almacenadas en colección `avatars` de Firestore. No requiere Storage ni Blaze.
- Para publicar, desde esta carpeta: `firebase.cmd deploy --only hosting,firestore:rules` (si Firebase CLI está disponible).
- La función de recompensas diarias incluida en `functions/` requiere Cloud Functions y puede necesitar Blaze; la interfaz no garantiza su funcionamiento en Spark.
- **Importante:** Firestore Spark tiene cuotas de almacenamiento y tráfico. Las fotos no son ilimitadas; esta implementación está pensada para una comunidad pequeña.
