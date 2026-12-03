// Khai báo import ?worker của Vite và các module ngôn ngữ của Monaco
declare module '*?worker' {
  const WorkerFactory: new () => Worker
  export default WorkerFactory
}

declare module 'monaco-editor/languages/definitions/java/register'
