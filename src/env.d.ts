/// <reference types="vite/client" />
/** The commit this build was made from, and the day. */
declare const __BUILD__: string;
interface Window {
  /** The loading screen that index.html brings along (src/boot/first.ts). */
  adunFirst?: import('./boot/first').First;
}
declare module 'virtual:bluemoji' {
  import type { ResolvedSlot } from './stickers/match';
  const slots: ResolvedSlot[];
  export default slots;
}
/** All pictures and models of VATRA in public/, as vite.config.ts finds them: assets/vatra/models/k-column.glb. */
declare module 'virtual:vatra-assets' {
  const files: readonly string[];
  export default files;
}
