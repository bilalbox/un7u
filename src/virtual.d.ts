declare module 'virtual:shapes' {
  const shapes: import('./lib/signed').Shapes;
  export default shapes;
}

/** The version and commit of the build, from `vite.config.ts`. */
declare const __APP_VERSION__: string;
