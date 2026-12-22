/// <reference types="vite/client" />
declare module 'virtual:bluemoji' {
  import type { ResolvedSlot } from './stickers/match';
  const slots: ResolvedSlot[];
  export default slots;
}
