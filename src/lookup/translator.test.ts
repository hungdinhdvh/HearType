import { describe, expect, it, vi } from 'vitest';
import { createTranslatorPort } from './translator';

function fakeTranslator(state: unknown = 'available') {
  const translate = vi.fn(async (text: string) => `vi:${text}`);
  const Translator = {
    availability: vi.fn(async () => state),
    create: vi.fn(async () => ({ translate })),
  };
  return { Translator, translate };
}

describe('createTranslatorPort', () => {
  it('is unavailable and rejects when Chrome has no Translator', async () => {
    const port = createTranslatorPort({});
    expect(await port.availability()).toBe('unavailable');
    await expect(port.translate('hard')).rejects.toThrow();
  });

  it('asks availability for English to Vietnamese and passes known states through', async () => {
    for (const state of ['unavailable', 'downloadable', 'downloading', 'available']) {
      const { Translator } = fakeTranslator(state);
      expect(await createTranslatorPort({ Translator }).availability()).toBe(state);
      expect(Translator.availability).toHaveBeenCalledWith({ sourceLanguage: 'en', targetLanguage: 'vi' });
    }
  });

  it('treats unknown answers and a throwing availability as unavailable', async () => {
    expect(await createTranslatorPort({ Translator: fakeTranslator('readily').Translator }).availability()).toBe('unavailable');
    const Translator = { availability: vi.fn(async () => Promise.reject(new Error('nope'))), create: vi.fn() };
    expect(await createTranslatorPort({ Translator }).availability()).toBe('unavailable');
    expect(await createTranslatorPort({ Translator: 42 }).availability()).toBe('unavailable');
  });

  it('creates the translator once for English to Vietnamese across many translations', async () => {
    const { Translator, translate } = fakeTranslator();
    const port = createTranslatorPort({ Translator });
    expect(await Promise.all([port.translate('hard'), port.translate('water')])).toEqual(['vi:hard', 'vi:water']);
    expect(await port.translate('tasks')).toBe('vi:tasks');
    expect(Translator.create).toHaveBeenCalledTimes(1);
    expect(Translator.create).toHaveBeenCalledWith({ sourceLanguage: 'en', targetLanguage: 'vi' });
    expect(translate).toHaveBeenCalledTimes(3);
  });

  it('translates the same text once', async () => {
    const { Translator, translate } = fakeTranslator();
    const port = createTranslatorPort({ Translator });
    await port.translate('It was hard.');
    expect(await port.translate('It was hard.')).toBe('vi:It was hard.');
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('creates again on the next call after create rejects', async () => {
    const { Translator } = fakeTranslator();
    Translator.create.mockRejectedValueOnce(new Error('NotAllowedError: needs a user gesture'));
    const port = createTranslatorPort({ Translator });
    await expect(port.translate('hard')).rejects.toThrow('user gesture');
    expect(await port.translate('hard')).toBe('vi:hard');
    expect(Translator.create).toHaveBeenCalledTimes(2);
  });

  it('does not remember a failed translation', async () => {
    const { Translator, translate } = fakeTranslator();
    translate.mockRejectedValueOnce(new Error('busy'));
    const port = createTranslatorPort({ Translator });
    await expect(port.translate('hard')).rejects.toThrow('busy');
    expect(await port.translate('hard')).toBe('vi:hard');
  });
});
