# Publicar CONTAPEPE en Firebase Hosting

El sitio de producción es https://contapepe.web.app/, dentro del proyecto Firebase contapepe. El repositorio conserva el flujo histórico de GitHub Pages deshabilitado.

1. Verificar el proyecto, el sitio y la revisión que se va a publicar. Con Node 24, crear .env.local a partir de .env.example y obtener la configuración vigente del proyecto por el canal habitual. Mantener el archivo local fuera de Git.
2. Ejecutar npm ci, npm test y npm run build. Revisar dist y comprobar que contiene únicamente la aplicación compilada.
3. Ejecutar npm exec -- firebase deploy --only hosting --project contapepe --config firebase.hosting.json. Este archivo contiene solo configuración de Hosting y publica dist en la raíz.
4. Comprobar la portada, el manifiesto, el service worker, los iconos y las cabeceras de caché. Probar acceso y adjuntos, sincronización entre dispositivos, PDF y exportaciones a Treyder.
5. Si una publicación falla, abrir el historial de Firebase Hosting y volver a la versión anterior. Revisar los pendientes de sincronización antes de cambiar de origen.

El acceso web a los adjuntos requiere que Storage permita GET desde el origen de producción. cors.json documenta la configuración aprobada para el traslado, incluidos los orígenes anteriores. La publicación normal no aplica CORS, reglas, cambios de cuenta ni migraciones de datos.

Si se autoriza recuperar la publicación histórica de Pages, configurar como fuente GitHub Actions en el repositorio, habilitar el flujo y ejecutarlo manualmente en main. El modo pages compila con base /CONTAPEPE/. La separación por origen se perdería mientras Pages estuviera de nuevo operativo.
