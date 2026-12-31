import { describe, expect, it } from 'vitest';
import { cutOf } from './spatial';

describe('the picture that cuts the cartridge of VATRA to its shape', () => {
  // A url() in a custom property is looked up from the style sheet that uses it (assets/), not from the page.
  it('is addressed in full, so that it is found from any style sheet', () => {
    expect(cutOf('./vatra/cart-uk.webp', 'https://friend.example/anun/?room=ABCD#x')).toBe('url("https://friend.example/anun/vatra/cart-uk.webp")');
    expect(cutOf('/ANUN.io/vatra/cart.webp', 'http://localhost:5198/ANUN.io/')).toBe('url("http://localhost:5198/ANUN.io/vatra/cart.webp")');
  });
});
