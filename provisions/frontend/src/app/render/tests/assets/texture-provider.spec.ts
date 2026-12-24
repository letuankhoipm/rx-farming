import { TextureProvider } from '@render/assets/texture-provider';

describe('TextureProvider', () => {
  const setup = () => {
    const warnings: string[] = [];
    const provider = new TextureProvider<string>(
      () => 'MAGENTA',
      (m) => warnings.push(m),
    );
    return { provider, warnings };
  };

  it('prefers the atlas over the placeholder', () => {
    const { provider } = setup();
    provider.registerPlaceholder('crop_carrot_2', 'placeholder');
    expect(provider.get('crop_carrot_2')).toBe('placeholder');
    provider.registerAtlas('crop_carrot_2', 'atlas');
    expect(provider.get('crop_carrot_2')).toBe('atlas');
  });

  it('edge case 4: falls back to the placeholder when the atlas lacks the key, then to magenta', () => {
    const { provider } = setup();
    provider.registerAtlas('other', 'atlas');
    provider.registerPlaceholder('carrot_sprout', 'placeholder');
    expect(provider.get('carrot_sprout')).toBe('placeholder');
    expect(provider.get('nope')).toBe('MAGENTA');
  });

  it('warns once per missing key', () => {
    const { provider, warnings } = setup();
    provider.get('nope');
    provider.get('nope');
    provider.get('other');
    expect(warnings.length).toBe(2);
  });

  it('removing the atlas falls back cleanly', () => {
    const { provider } = setup();
    provider.registerPlaceholder('k', 'placeholder');
    provider.registerAtlas('k', 'atlas');
    provider.clearAtlas();
    expect(provider.get('k')).toBe('placeholder');
  });

  it('lists sorted unique keys and reports presence', () => {
    const { provider } = setup();
    provider.registerPlaceholder('b', '1');
    provider.registerPlaceholder('a', '1');
    provider.registerAtlas('a', '2');
    expect(provider.keys()).toEqual(['a', 'b']);
    expect(provider.has('a')).toBeTrue();
    expect(provider.has('z')).toBeFalse();
  });

  it('disposes placeholders and the fallback on destroy', () => {
    const { provider } = setup();
    provider.registerPlaceholder('a', 'P');
    provider.get('missing');
    const disposed: string[] = [];
    provider.destroy((t) => disposed.push(t));
    expect(disposed.sort()).toEqual(['MAGENTA', 'P']);
    expect(provider.has('a')).toBeFalse();
  });
});
