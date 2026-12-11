# CONTAPEPE

Aplicación de mediciones para trabajos de pintura.

## Manual de uso

Abre [CONTAPEPE](https://macisenior.github.io/CONTAPEPE/) e inicia sesión con tu cuenta autorizada.

### Medir una obra

En **Mediciones**, indica el cliente y la dirección. Selecciona el tipo de estancia e introduce las medidas. Puedes añadir horas y fotos desde **Cámara** o **Galería**. Usa **Guardar y siguiente estancia** para continuar midiendo o **Guardar y finalizar** para volver al listado. Desde **Obras y clientes** puedes buscar una obra, abrirla y editar sus datos o estancias.

### Preparar un presupuesto o albarán

1. Abre una obra y pulsa **Presupuesto**, o entra en **Presupuestos** y selecciona la obra.
2. Revisa qué estancias incluyes, los precios por metro cuadrado u hora y las descripciones. Usa **Guardar borrador** para conservar esa valoración.
3. En **Tipo de documento**, elige **Presupuesto** (predeterminado) o **Albarán de venta**. Ambos usan las mismas mediciones, descripciones e importes. El selector solo cambia el documento que se genera.
4. Elige el **Formato del PDF**:
   - **Simplificado por estancias:** una fila por estancia con la descripción resumida y su importe.
   - **Detallado por estancias:** desglosa los trabajos de cada estancia con cantidades, precios unitarios, importes y subtotales.
   - **Agrupado por trabajos:** reúne las partidas que tienen la misma descripción, unidad y precio unitario, aunque procedan de distintas estancias.
5. Pulsa **Generar PDF**. Usa **Ver PDF** para abrir la vista previa o **Descargar PDF** para guardar `presupuesto-hiz.pdf` o `albaran-venta-hiz.pdf`.

### Exportar un presupuesto a Treyder

1. Abre el presupuesto y revisa las estancias incluidas. Para fijar el precio completo de una estancia, abre su detalle, elige **Modalidad de valoración → Importe directo** e introduce el importe sin IVA. Guarda el borrador si quieres conservar esa valoración.
2. En **Formato para Treyder**, elige **Simplificado por estancia** para obtener una partida por estancia, o **Detallado por mediciones** para desglosar superficies y horas. El detallado agrupa paredes y techo de la misma estancia cuando tienen el mismo precio unitario. Un importe directo siempre lleva cantidad 1.
3. Pulsa **Exportar a Treyder**. Guarda el archivo `.xls`, identificado por cliente, fecha, hora y formato. Anota el número de partidas, las filas de importación y el total sin IVA que muestra CONTAPEPE.
4. En Treyder, abre el presupuesto de destino y usa la importación de líneas desde Excel con la plantilla de importación guardada. Selecciona el archivo y el intervalo indicado por CONTAPEPE. La primera fila se deja vacía, así que la importación empieza en la fila 2.
5. Si revisas la asignación de columnas, usa **A** para código de artículo (siempre 1), **B** para concepto, **C** para cantidad y **D** para precio unitario sin IVA. Comprueba en Treyder el número de partidas y el total sin IVA antes de dar por buena la importación.

Si CONTAPEPE avisa de que el redondeo por partida del detallado no cuadra con el presupuesto, exporta en formato simplificado para conservar el total exacto.

### Valorar mediciones recibidas

1. En la portada, pulsa **Valorar mediciones recibidas**. Selecciona un PDF de hasta 10 MB o usa **Añadir partida manual**. La lectura del PDF se realiza en el navegador.
2. Confirma el cliente y la obra, revisa las cantidades finales y añade los precios unitarios. Si una partida aparece como **Pendiente de revisión**, contrástala con el original, corrígela si hace falta y márcala como revisada. Un PDF escaneado se puede consultar desde **Ver PDF original** para introducir las partidas a mano.
3. Usa **Guardar borrador**. El presupuesto aparecerá en el listado de **Presupuestos** con la indicación **Mediciones recibidas** y se incluirá, con su PDF, en las copias de seguridad.
4. Genera un presupuesto o albarán en PDF, compártelo o exporta a Treyder. En el Treyder simplificado cada partida tiene cantidad 1 y su importe completo. En el detallado se usan la cantidad y el precio unitario editados. El código de artículo de Treyder es siempre 1.

Para valorar una partida por separado, despliega **Mediciones individuales** y cambia el **Modo de valoración**. Al activarlo por primera vez, los parciales heredan el precio de la partida. Puedes editar sus cantidades y precios, desmarcar líneas o añadir otras. Las deducciones mantienen su signo negativo. El detallado muestra las líneas incluidas y el simplificado usa su importe conjunto. Si abriste un borrador creado antes de esta mejora, usa **Recuperar mediciones del PDF** para buscarlas en el original asociado.

Después de guardar, espera a que **Presupuestos** indique **Sincronizado** antes de continuar en otro dispositivo. Para comprobar un Excel detallado en Treyder, coteja el total sin IVA y, si el presupuesto tiene deducciones, comprueba que las cantidades negativas se hayan importado con su signo.

### Compartir por WhatsApp

Pulsa **Compartir PDF** y elige WhatsApp si aparece en el menú de compartir del dispositivo. Si el navegador no permite compartir archivos directamente, usa **Descargar PDF** y adjunta el archivo desde WhatsApp. Comprueba el tipo de documento y el formato antes de enviarlo.

### Instalar CONTAPEPE como aplicación

- **Android (Chrome):** abre CONTAPEPE, entra en el menú del navegador y busca **Instalar aplicación** o **Añadir a pantalla de inicio**.
- **iPhone (Safari):** abre CONTAPEPE, pulsa **Compartir → Añadir a pantalla de inicio** y confirma con **Añadir**. Si aparece **Abrir como app web**, déjalo activado.
- **Ordenador (Chrome o Edge):** abre CONTAPEPE y pulsa el icono de instalación de la barra de direcciones o busca la opción de instalar en el menú del navegador.

Después podrás abrir CONTAPEPE desde el icono del rodillo. Inicia sesión por primera vez con conexión. Cuando vuelvas a tener conexión tras trabajar sin ella, deja la aplicación abierta hasta que se complete la sincronización. Para guardar una copia, entra en **Configuración → Descargar copia**.

## Iniciar en desarrollo

Para probar la sincronización de mediciones recibidas en un entorno con Firebase, aplica a ese entorno la regla de `received-pdfs` de `storage.rules.example` con el UID autorizado correspondiente y las mismas condiciones CORS de descarga de los adjuntos. El PDF se sincroniza al guardar, por Firebase Storage, separado de los datos del presupuesto.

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

## Publicación

Consulta [Publicar CONTAPEPE en Firebase Hosting](PUBLICAR-HOSTING.md).
