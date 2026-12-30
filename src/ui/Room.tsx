import type { ComponentChildren } from 'preact';
import { patch, settings, t } from '../app/settings';
import { CARTRIDGES, type Cartridge } from '../games';
import { isGameId } from '../games/cores';
import { go } from '../app/nav';
import { loadVatra } from '../games/vatra/door';
import { Logo } from './art';
import { css } from './camera';
import { Icon } from './icons';
import { LegendFaces, TrayTop } from './Legend';
import { holding, poseOf, reach, type Hold, type Plan } from './roomPlan';

const px = (v: number): string => `${v.toFixed(2)}px`;
export const held = ({ x, y, z, yaw, pitch }: Hold): string => `translate3d(${px(x)}, ${px(y)}, ${px(z)}) rotateY(${yaw.toFixed(3)}deg) rotateX(${pitch.toFixed(3)}deg)`;
const at = (x: number, y: number, z: number): string => `translate3d(${px(x)}, ${px(y)}, ${px(z)})`;

/** A solid thing: as wide as --x, as high as --y, as deep as --z. It stands on the middle of its lower side. */
const Box = ({ cls, x, y, z, place, children }: { cls: string; x: number; y: number; z: number; place?: string; children?: ComponentChildren }) => (
  <div class={`box ${cls}`} style={{ '--x': px(x), '--y': px(y), '--z': px(z), transform: place }}>
    <i class="f-up" />
    <i class="f-left" />
    <i class="f-right" />
    {children ?? <i class="f-front" />}
  </div>
);
/** What a thing keeps from the light, on the table. */
const Shade = ({ x, z, w, d, cls = '' }: { x: number; z: number; w: number; d: number; cls?: string }) => (
  <i class={`shade ${cls}`} style={{ width: px(w), height: px(d), left: px(-w / 2), top: px(-d / 2), transform: `${at(x, -1, z)} rotateX(90deg)` }} />
);

const Face = ({ cart }: { cart: Cartridge }) => {
  const tr = t.value;
  const { title, tagline } = cart.text(tr);
  return (
    <span class="f-front gc-shell">
      <i class="gc-grip" />
      <span class="gc-label">
        <cart.Art />
        <span class="gc-seats" aria-label={`${cart.minPlayers}–${tr.common.players(cart.maxPlayers)}`}>
          <Icon name="people" size={15} />
          {cart.minPlayers}–{cart.maxPlayers}
        </span>
        {cart.planned && (
          <span class="gc-soon">
            <Icon name="lock" size={13} />
            {tr.hub.soon}
          </span>
        )}
      </span>
      <span class="gc-plate">
        <b>{title}</b>
        <small>{tagline}</small>
      </span>
      {!cart.planned && (
        <span class="gc-go">
          <Icon name="play" size={18} />
          {tr.hub.play}
        </span>
      )}
    </span>
  );
};

const Cart = ({ cart, plan, i }: { cart: Cartridge; plan: Plan; i: number }) => {
  const { w, h, d } = plan.cart;
  const { x, z, yaw } = plan.spots[i]!;
  const inside = (
    <>
      <i class="f-up" />
      <i class="f-down" />
      <i class="f-left" />
      <i class="f-right" />
      <Face cart={cart} />
    </>
  );
  // The hand takes it by the upper edge, so it turns about the lower one.
  const style = { '--x': px(w), '--y': px(h), '--z': px(d), '--spot': `${at(x, -d / 2, z)} rotateY(${yaw}deg) translateZ(${px(h / 2)})` };
  return (
    <li class={`gc ${cart.tone} ${cart.planned ? 'planned' : 'ready'}`} data-cart={cart.id}>
      {cart.planned ? (
        <span class="box gc-body" style={style}>
          {inside}
        </span>
      ) : (
        <button
          type="button"
          class="box gc-body quiet"
          style={style}
          data-first={cart.id === settings.value.game || undefined}
          onClick={() => {
            if (isGameId(cart.id)) patch({ game: cart.id });
            go('menu');
          }}
        >
          {inside}
        </button>
      )}
      <i class="shade gc-shade" style={{ width: px(w), height: px(h), left: px(-w / 2), top: px(-h / 2), transform: `${at(x + d * 0.35, -1, z + d * 0.1)} rotateY(${yaw}deg) rotateX(90deg)` }} />
    </li>
  );
};

/** VATRA is no toy: forged iron on a tray of its own, with embers under it. The tray belongs to the table and stays when the cartridge goes. */
const Legend = ({ plan }: { plan: Plan }) => {
  const { tray } = plan;
  const i = plan.spots.length - 1;
  const { cart } = holding(plan, i);
  const { x, z, lift } = plan.spots[i]!;
  // Whoever reaches for it will want it: by the time it is in the console it is here.
  const reached = (): void => void loadVatra();
  const place = { l: (tray.w - cart.w) / 2 + x - tray.x, t: (tray.d - cart.h) / 2 + z - tray.z, w: cart.w, h: cart.h };
  return (
    <li class="gc legend" data-cart="vatra">
      <button
        type="button"
        class="box gc-body quiet"
        style={{ '--x': px(cart.w), '--y': px(cart.h), '--z': px(cart.d), '--spot': `${at(x, -cart.d / 2 - lift, z)} translateZ(${px(cart.h / 2)})` }}
        aria-label={t.value.hub.vatra}
        onPointerEnter={reached}
        onFocus={reached}
        onPointerDown={reached}
        onClick={() => go('vatra')}
      >
        <LegendFaces />
      </button>
      <i class="shade gc-shade" style={{ width: px(cart.w), height: px(cart.h), left: px(-cart.w / 2), top: px(-cart.h / 2), transform: `${at(x + cart.d * 0.2, -lift - 0.6, z)} rotateX(90deg)` }} />
      <i class="lg-pool" style={{ width: px(tray.w * 1.5), height: px(tray.d * 1.4), left: px(-tray.w * 0.75), top: px(-tray.d * 0.7), transform: `${at(tray.x, -0.5, tray.z)} rotateX(90deg)` }} />
      <div class="box lg-tray" style={{ '--x': px(tray.w), '--y': px(tray.h), '--z': px(tray.d), transform: at(tray.x, 0, tray.z) }}>
        <span class="f-up">
          <TrayTop w={tray.w} d={tray.d} place={place} />
        </span>
        <i class="f-left" />
        <i class="f-right" />
        <i class="f-front" />
      </div>
    </li>
  );
};

/** Cartridges on a table, and behind them the console and the old television they are played on. */
export const Room = ({ plan }: { plan: Plan }) => {
  const tr = t.value;
  const { lens, cart, tv, glass, deck, shots, tall } = plan;
  const { table, wall } = reach(plan);
  const deep = table.front - table.back;
  return (
    <section class={`den${tall ? ' tall' : ''}`} aria-label={tr.hub.title} style={{ perspective: px(lens.far), perspectiveOrigin: `${px(lens.x)} ${px(lens.y)}`, '--cw': px(cart.w), '--gw': px(glass.w) }}>
      <div class="den-cam" style={{ left: px(lens.x), top: px(lens.y), transform: css(poseOf(plan, shots.rest)) }}>
        <i class="den-wall" style={{ width: px(wall.w), height: px(wall.h), left: px(-wall.w / 2), top: px(-wall.h), transform: at(0, 0, table.back) }} />
        <i class="den-table" style={{ width: px(table.w), height: px(deep), left: px(-table.w / 2), top: px(-deep / 2), transform: `${at(0, 0, table.back + deep / 2)} rotateX(90deg)`, '--tvx': px(tv.x + table.w / 2), '--tvz': px(tv.z - table.back) }} />

        {tall && (
          <>
            <Shade x={tv.x + cart.w * 0.1} z={tv.z - tv.d * 0.4} w={tv.w * 1.2} d={tv.d * 1.35} />
            <Box cls="chest" x={tv.w * 0.94} y={-tv.y} z={tv.d * 1.1} place={at(tv.x, 0, tv.z - tv.d * 0.5)} />
          </>
        )}
        {!tall && <Shade x={tv.x + cart.w * 0.1} z={tv.z - tv.d * 0.42} w={tv.w * 1.08} d={tv.d * 1.2} />}
        <Box cls="tv-back" x={tv.w * 0.76} y={tv.h * 0.8} z={tv.d * 0.7} place={at(tv.x, tv.y - tv.h * 0.06, tv.z - tv.d * 0.65)} />
        <Box cls="tv" x={tv.w} y={tv.h} z={tv.d * 0.3} place={at(tv.x, tv.y, tv.z - tv.d * 0.15)}>
          <div class="f-front tv-face">
            <div class="tv-glass" style={{ width: px(glass.w), height: px(glass.h) }}>
              <div class="tv-picture">
                <Logo />
                <h1>{tr.hub.pick}</h1>
              </div>
              <i class="tv-static" />
              <i class="tv-beam" />
              <i class="tv-shine" />
            </div>
            <div class="tv-chin" aria-hidden="true">
              <i class="tv-holes" />
              <i class="tv-lamp" />
              <i class="tv-knob" />
              <i class="tv-knob" />
            </div>
          </div>
        </Box>

        <Shade x={deck.x + cart.w * 0.08} z={deck.z + cart.w * 0.04} w={deck.w * 1.08} d={deck.d * 1.2} />
        <div class="deck3" data-deck>
          <Box cls="deck-body" x={deck.w} y={deck.h} z={deck.d} place={at(deck.x, 0, deck.z)}>
            <div class="f-front deck-face" aria-hidden="true">
              <span class="deck-lamps">
                <i />
                <i />
                <i />
                <i />
              </span>
              <i class="deck-vents" />
              <i class="deck-port" />
              <i class="deck-port" />
            </div>
          </Box>
          <Box cls="deck-neck" x={deck.neck} y={deck.collar} z={cart.d * 2.5} place={at(deck.x, -deck.h, deck.slot)} />
        </div>

        <ul>
          {CARTRIDGES.map((c, i) => (
            <Cart key={c.id} cart={c} plan={plan} i={i} />
          ))}
          <Legend plan={plan} />
        </ul>
      </div>
    </section>
  );
};
