// Vite's `?worker` imports (Monaco's editor worker) and Monaco's per-language registration modules.
declare module '*?worker' {
  const WorkerFactory: new () => Worker
  export default WorkerFactory
}

declare module 'monaco-editor/languages/definitions/java/register'
