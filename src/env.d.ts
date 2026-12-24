/// <reference types="vite/client" />
/** The commit this build was made from, and the day. */
declare const __BUILD__: string;
declare module 'virtual:bluemoji' {
  import type { ResolvedSlot } from './stickers/match';
  const slots: ResolvedSlot[];
  export default slots;
}
