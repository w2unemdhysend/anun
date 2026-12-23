import type { Tier } from './tiers';

/** What a browser is willing to say about the machine it runs on. */
export interface Device {
  cores: number | undefined;
  /** Gigabytes, rounded and capped at 8 by the browser. Safari and Firefox keep it to themselves. */
  memory: number | undefined;
  mobile: boolean;
  /** Name of the graphics chip, or '' before a WebGL context exists. */
  gpu: string;
  maxTexture: number;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** Chips that were already modest when their phones were new. */
const WEAK_MOBILE = /mali-(4\d\d|t\d+|g31|g51)|adreno \(tm\) ([2-4]\d\d|50\d)|powervr (sgx|rogue ge)|videocore/i;
const BUDGET_MOBILE = /mali-g(52|57|68)|adreno \(tm\) (5[1-9]\d|6[01]\d)|powervr/i;
const STRONG_MOBILE = /adreno \(tm\) (7[3-9]\d|8\d\d)|mali-g(71[05]|72\d|9\d\d)|immortalis|xclipse/i;
/** Graphics built into a processor: fine for the table, short of breath at full resolution. */
const OLD_BUILT_IN = /intel.*(hd graphics|gma)(?! (5|6)\d\d)|geforce (8|9)\d{3}|radeon hd/i;
/** Graphics cards with fans of their own, and the largest Apple chips. */
const GAMING = /\brtx\b|gtx 1(0[678]|6[56])0|radeon(\(tm\))? (rx (5[67]|[67]\d|9\d)\d\d|pro w)|\barc\b.* [ab][57]\d\d|apple m\d+ (pro|max|ultra)/i;
const BUILT_IN = /intel.*(uhd|hd graphics|iris)|radeon(\(tm\))? (vega|graphics)|vega \d/i;

/** Best tier to start from. Deliberately modest: a phone that turns out faster is one tap away from more. */
export function guessTier(d: Device): Tier {
  if (SOFTWARE.test(d.gpu)) return 'lite';
  if (d.mobile) {
    if (d.maxTexture < 8192 || WEAK_MOBILE.test(d.gpu) || (d.memory ?? 4) <= 2 || (d.cores ?? 4) <= 2) return 'lite';
    // An iPhone says nothing about memory, and its six cores are worth eight of anyone else's.
    if (/apple/i.test(d.gpu)) return (d.cores ?? 6) <= 4 ? 'low' : 'balanced';
    if (BUDGET_MOBILE.test(d.gpu) || (d.memory ?? 4) <= 4 || (d.cores ?? 4) <= 4) return 'low';
    return STRONG_MOBILE.test(d.gpu) && d.memory! >= 8 ? 'high' : 'balanced';
  }
  if (d.maxTexture < 8192 || OLD_BUILT_IN.test(d.gpu) || (d.cores ?? 4) <= 2 || (d.memory ?? 4) <= 2) return 'low';
  if (BUILT_IN.test(d.gpu) || (d.cores ?? 4) <= 4) return 'balanced';
  return GAMING.test(d.gpu) ? 'ultra' : 'high';
}

/** Without a context only the processor, the memory and the kind of device are known. */
export function readDevice(gl?: WebGL2RenderingContext | WebGLRenderingContext): Device {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } };
  let gpu = '';
  if (gl) {
    gpu = String(gl.getParameter(gl.RENDERER) ?? '');
    const info = /webkit|mozilla|^$/i.test(gpu) ? gl.getExtension('WEBGL_debug_renderer_info') : null;
    if (info) gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '');
  }
  return {
    cores: nav.hardwareConcurrency || undefined,
    memory: nav.deviceMemory,
    // An iPad introduces itself as a Mac, but no Mac has a touch screen.
    mobile: nav.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent) || (/Mac/.test(nav.userAgent) && nav.maxTouchPoints > 1),
    gpu,
    maxTexture: gl ? Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 16384,
  };
}
