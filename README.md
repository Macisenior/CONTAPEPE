# CONTAPEPE

Aplicación de mediciones para trabajos de pintura.

## Iniciar en desarrollo

```powershell
npm install
npm run dev
```

Abre la dirección local que muestra Vite (normalmente `http://localhost:5173`).

## Comprobaciones

```powershell
npm test
npm run build
```

## Configuración de Firebase

1. Copia `.env.example` a `.env.local` y añade la configuración web y el UID autorizado. La contraseña se introduce en la pantalla de sesión. Sin configuración, la aplicación funciona en un espacio local independiente.
2. Los archivos `firestore.rules` y `storage.rules` con el UID real se conservan localmente. En un clon nuevo, créalos desde las plantillas `.rules.example` y sustituye el marcador por el UID correspondiente. Para el emulador puedes usar un UID ficticio en ambos. Las obras, el cliente, las estancias y sus mediciones se guardan en un documento por obra, con los archivos en Storage.
3. Configura CORS de Storage para permitir GET desde los orígenes concretos que usarás. Las fotos se descargan con el SDK autenticado, sin generar enlaces de descarga en la aplicación. Consulta [Firebase Storage](https://firebase.google.com/docs/storage/web/download-files#cors_configuration).
4. Las pruebas de acceso se ejecutan exclusivamente con el proyecto de demostración:

```powershell
npx firebase emulators:exec --project demo-contapepe --only firestore,storage "node tests/firebase-rules.mjs"
```

## Migración y verificación

Los borradores de Presupuestos conservan una copia de las medidas utilizadas y se
sincronizan en `users/{uid}/budgets`. Para habilitar esta colección en producción,
actualiza las reglas de Firestore desde la plantilla con el UID autorizado y
despliégalas en el proyecto correspondiente antes de publicar la aplicación.

1. Abre CONTAPEPE en el mismo navegador, perfil, dirección y puerto de la fase anterior. Desde **Configuración**, pulsa **Importar obras de la fase anterior**. El original sigue en `localStorage`. Si cambias de origen, importa primero desde el anterior y usa **Descargar copia** / **Restaurar copia**.
2. La restauración combina datos y omite identificadores ya presentes. Conserva el JSON en lugar seguro, pues incluye los datos de las obras y las fotos. La copia incluye obras guardadas localmente, incluso pendientes de sincronizar.
3. Con la configuración y reglas aprobadas, espera el estado **Sincronizado**. En otro perfil o dispositivo, inicia sesión y contrasta el número de obras, las medidas y las fotos por estancia. Verifica antes de retirar cualquier dato de la fase anterior.

## Trabajo sin conexión

En la compilación de producción, abre la aplicación una vez en HTTPS o localhost para instalar la caché local. Inicia sesión una primera vez con conexión. Los borradores y las operaciones pendientes, con sus fotos, se guardan en IndexedDB en ese navegador. Al volver la conexión, mantén la aplicación abierta hasta que sincronice. Si hay un conflicto entre dispositivos, los cambios locales quedan pendientes. Descarga una copia antes de resolverlo.

### Limpieza de fotografías

Al confirmar una revisión en Firestore, las rutas eliminadas se apuntan en el mismo documento. Durante la sincronización se borran las dos variantes, incluso si una ya no existe. La operación queda pendiente hasta que ambas se hayan retirado. Los borradores, las colas locales y los archivos que siguen referenciados se conservan. No se hace un barrido del bucket ni se limpian las subidas que nunca llegaron a confirmarse en Firestore.

### CORS y protocolo para dos dispositivos

`cors.json` incluye los orígenes locales habituales y `https://macisenior.github.io`. Revisa la configuración CORS actual del bucket y conserva los orígenes que sigan en uso antes de aplicar cambios:

```powershell
gcloud storage buckets update gs://NOMBRE_REAL_DEL_BUCKET --cors-file=cors.json
```

1. **Acceso.** Desde ordenador y móvil, comprueba el inicio de sesión con el usuario autorizado. Con una sesión distinta y sin sesión, comprueba que las reglas deniegan leer y escribir obras y fotos. Usa la prueba de emulador para el acceso directo.
2. **Medición sin conexión.** En el móvil, crea una obra ficticia, activa el modo avión y añade salón, dos habitaciones y cocina, con fotos distintas. Introduce algún decimal con coma y otro con punto. Deja una estancia a medias, cierra y vuelve a abrir, y verifica el borrador.
3. **Sincronización.** Reconecta y finaliza. Espera a que desaparezcan las operaciones pendientes. En el ordenador, actualiza el listado y compara las cuatro estancias, medidas, miniaturas y fotos.
4. **Conflicto y limpieza.** Con datos ficticios, abre la misma obra en ambos dispositivos y guarda una edición en cada uno. Comprueba que se conserva la edición pendiente. Resuelve ese caso de prueba por separado. En otra obra ficticia, elimina una foto, sincroniza y comprueba que desaparecen su original y su miniatura mientras ambas variantes de las otras fotos siguen disponibles.
5. **Copia.** Descarga una copia de una obra ficticia y comprueba su restauración en un espacio de pruebas. Durante todo el protocolo, deja intactos los datos reales de la fase anterior.

## GitHub Pages

`npm run build -- --mode pages` compila con base `/CONTAPEPE/`. Los comandos normales conservan la base local. El workflow de Pages solo se ejecuta manualmente desde `main`.

Cuando se apruebe la publicación, añade en **Settings → Secrets and variables → Actions → Variables** los cinco valores `VITE_FIREBASE_*` de `.env.example`, omitiendo el ID del proyecto, que ya fija el workflow. Son valores de configuración del cliente web y estarán disponibles en la aplicación compilada. Las contraseñas y claves privadas se mantienen fuera de esas variables.

En **Settings → Pages**, selecciona **GitHub Actions** como fuente. En **Actions**, ejecuta manualmente **Publicar CONTAPEPE en GitHub Pages** desde `main`.
