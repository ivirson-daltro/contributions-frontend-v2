import { Typeahead } from './typeahead';

describe('Typeahead', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for a pause and at least three letters before searching', async () => {
    const fetch = vi.fn().mockResolvedValue(['Ana']);
    const lookup = new Typeahead<string>(fetch, vi.fn());

    lookup.input('an');
    await vi.advanceTimersByTimeAsync(500);
    expect(fetch).not.toHaveBeenCalled();

    lookup.input('ana');
    lookup.input('ana ');
    await vi.advanceTimersByTimeAsync(300);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('ana');
    expect(lookup.results()).toEqual(['Ana']);
  });

  it('flags an empty result and clears when the term gets short', async () => {
    const lookup = new Typeahead<string>(vi.fn().mockResolvedValue([]), vi.fn());

    lookup.now('zzz');
    await vi.advanceTimersByTimeAsync(0);
    expect(lookup.noMatch()).toBe(true);

    lookup.input('zz');
    expect(lookup.noMatch()).toBe(false);
  });

  it('ignores a slow answer that arrives after a newer search', async () => {
    let resolveFirst: (value: string[]) => void = () => undefined;
    const fetch = vi.fn()
      .mockReturnValueOnce(new Promise<string[]>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce(['Bruno']);
    const lookup = new Typeahead<string>(fetch, vi.fn());

    lookup.now('ana');
    lookup.now('bru');
    await vi.advanceTimersByTimeAsync(0);
    resolveFirst(['Ana']);
    await vi.advanceTimersByTimeAsync(0);
    expect(lookup.results()).toEqual(['Bruno']);
  });
});
