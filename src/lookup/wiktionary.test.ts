import { describe, expect, it } from 'vitest';
import {
  findEnPronunciationSection,
  isWordInfo,
  parseEnDefinitions,
  parseEnPronunciation,
  parseViWiktionary,
  type WordInfo,
} from './wiktionary';

const VI_HARD_HTML = `
<div class="mw-content-ltr mw-parser-output" lang="vi" dir="ltr">
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh"><span>Tiếng Anh</span></h2></div>
  <div id="rank"><table><tbody><tr><th>Thứ hạng phổ biến</th></tr><tr><td>family</td></tr></tbody></table></div>
  <div class="mw-heading mw-heading3"><h3 id="Cách_phát_âm">Cách phát âm</h3></div>
  <ul><li><a href="/wiki/Wiktionary:IPA">IPA</a>: <span class="IPA">/ˈhɑːrd/</span></li></ul>
  <table class="audiotable"><tbody><tr>
    <td class="audiolinkinfo"><img src="//thumb.wikimedia.org/Loudspeaker.svg.png" /> Hoa Kỳ</td>
    <td class="audiofile"><audio><source src="//upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3" type="audio/mpeg" /></audio></td>
    <td class="IPA audiolink">[ˈhɑːrd]</td>
  </tr></tbody></table>
  <div class="mw-heading mw-heading3"><h3 id="Tính_từ">Tính từ</h3><span class="mw-editsection">[sửa]</span></div>
  <p><span class="infl-inline"><b>hard</b> (<i><a>so sánh hơn</a></i> <b><a>harder</a></b>, <i><a>so sánh nhất</a></i> <b><a>hardest</a></b>)</span></p>
  <ol>
    <li><a>Cứng</a>, <a>rắn</a>.
      <dl><dd><i><b>hard</b> as steel</i> —  rắn như thép</dd></dl>
    </li>
    <li><span class="ib-brac qualifier-brac">(</span><span class="ib-content qualifier-content">Từ Mỹ, nghĩa Mỹ</span><span class="ib-brac qualifier-brac">)</span> <a>Rắn chắc</a>, <a>cứng cáp</a>.
      <dl><dd><i><b>hard</b> muscles</i> —  bắp thịt rắn chắc</dd></dl>
    </li>
  </ol>
  <div class="mw-heading mw-heading4"><h4 id="Thành_ngữ">Thành ngữ</h4></div>
  <ul>
    <li><b>hard and fast</b>: <a>Cứng rắn</a>, <a>chặt chẽ</a> (nguyên tắc, luật lệ...).</li>
    <li><b>hard as nails</b>: <span class="use-with-mention">Xem <span class="mention"><a href="/wiki/nail">nail</a></span></span></li>
  </ul>
  <div class="mw-heading mw-heading3"><h3 id="Phó_từ">Phó từ</h3></div>
  <p><b>hard</b></p>
  <ol><li><a>Hết sức</a>, <a>cố gắng</a>.</li></ol>
  <div class="mw-heading mw-heading3"><h3 id="Tham_khảo">Tham khảo</h3></div>
  <ul><li>Hồ Ngọc Đức</li></ul>
</div>
`;

const VI_WATER_MULTI_LANG_HTML = `
<div class="mw-parser-output">
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh"><span>Tiếng Anh</span></h2></div>
  <div class="mw-heading mw-heading3"><h3 id="Từ_nguyên">Từ nguyên</h3></div>
  <p>Từ Tiếng Anh cũ wæter.</p>
  <div class="mw-heading mw-heading3"><h3 id="Cách_phát_âm">Cách phát âm</h3></div>
  <ul><li>IPA: <span class="IPA">/ˈwɔːtə(r)/</span></li></ul>
  <figure typeof="mw:File"><img src="//upload.wikimedia.org/wikipedia/commons/0/02/Stilles_Mineralwasser.jpg" /></figure>
  <table class="audiotable"><tbody><tr>
    <td>Hoa Kỳ</td>
    <td><audio><source src="https://evil.example.com/water.mp3" type="audio/mpeg" /></audio></td>
  </tr></tbody></table>
  <div class="mw-heading mw-heading3"><h3 id="Danh_từ">Danh từ</h3></div>
  <ol><li><a>Nước</a>.</li></ol>
  <div class="mw-heading mw-heading4"><h4 id="Từ_liên_hệ">Từ liên hệ</h4></div>
  <ul><li>watery</li></ul>
  <div class="mw-heading mw-heading3"><h3 id="Ngoại_động_từ">Ngoại động từ</h3></div>
  <ol><li><a>Tưới</a> nước.</li></ol>
  <div class="mw-heading mw-heading4"><h4 id="Chia_động_từ">Chia động từ</h4></div>
  <div class="NavFrame"><table><tr><td>to water</td></tr></table></div>
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Hà_Lan"><span>Tiếng Hà Lan</span></h2></div>
  <div class="mw-heading mw-heading3"><h3 id="Danh_từ_2">Danh từ</h3></div>
  <ol><li>Nghĩa tiếng Hà Lan không được lọt vào.</li></ol>
</div>
`;

const VI_AWESOME_IPA_HTML = `
<div class="mw-parser-output">
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh">Tiếng Anh</h2></div>
  <div class="mw-heading mw-heading3"><h3 id="Cách_phát_âm">Cách phát âm</h3></div>
  <ul>
    <li>(<span class="usage-label-accent"><a>phát âm giọng Anh chuẩn</a></span>) <a>IPA</a><sup>(<a>ghi chú</a>)</sup>: <span class="IPA nowrap">/ˈɔː.səm/</span></li>
    <li>(<span class="usage-label-accent"><a>Anh Mỹ thông dụng</a></span>) <a>IPA</a>: <span class="IPA nowrap">/ˈɔ.səm/</span></li>
    <li>(Anh, Mỹ) IPA: <span class="IPA">/ˈɔːsəm/</span></li>
    <li>Vần: <span class="IPA">-ɔːsəm</span></li>
  </ul>
  <div class="mw-heading mw-heading3"><h3 id="Tính_từ">Tính từ</h3></div>
  <ol><li>Tuyệt vời.</li></ol>
</div>
`;

const VI_ANSWERED_HTML = `
<div class="mw-parser-output">
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh">Tiếng Anh</h2><span class="mw-editsection">[sửa]</span></div>
  <div class="mw-heading mw-heading3"><h3 id="Động_từ">Động từ</h3></div>
  <p><span class="headword-line"><strong class="Latn headword" lang="en">answered</strong></span></p>
  <ol><li><i>Dạng</i> <span class="form-of-definition use-with-mention">quá khứ đơn và phân từ quá khứ của <span class="form-of-definition-link"><i class="Latn mention" lang="en"><a href="/wiki/answer#Tiếng_Anh" title="answer">answer</a></i></span></span></li></ol>
</div>
`;

const VI_WALKED_HTML = `
<div class="mw-parser-output">
  <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh"><span>Tiếng Anh</span></h2></div>
  <div class="mw-heading mw-heading3"><h3 id="Động_từ">Động từ</h3></div>
  <p><b>walked</b></p>
  <ol><li><span class="use-with-mention"><a>Quá khứ</a> và <a>phân từ</a> quá khứ của <span class="mention"><a href="/wiki/walk" title="walk">walk</a></span></span></li></ol>
</div>
`;

const EN_PRONUNCIATION_HTML = `
<div class="mw-parser-output">
  <div class="mw-heading mw-heading3"><h3 id="Pronunciation">Pronunciation</h3></div>
  <ul>
    <li>(<span class="usage-label-accent"><a>Received Pronunciation</a></span>) enPR: <span class="enPR">häd</span>, <a>IPA</a><sup>(<a>key</a>)</sup>: <span class="IPA nowrap">/hɑːd/</span></li>
    <li><table class="audiotable"><tbody><tr>
      <td>Audio (<span class="usage-label-accent"><a>Southern England</a></span>):</td>
      <td class="audiofile"><audio data-mwtitle="LL-Q1860_(eng)-Vealhurl-hard.wav">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/LL-Q1860_%28eng%29-Vealhurl-hard.wav/LL-Q1860_%28eng%29-Vealhurl-hard.wav.ogg" type="audio/ogg" />
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/LL-Q1860_%28eng%29-Vealhurl-hard.wav/LL-Q1860_%28eng%29-Vealhurl-hard.wav.mp3" type="audio/mpeg" />
      </audio></td>
    </tr></tbody></table></li>
    <li>(<span class="usage-label-accent"><a>General American</a></span>) IPA: <span class="IPA">/hɑɹd/</span></li>
    <li><table class="audiotable"><tbody><tr>
      <td>Audio (US):</td>
      <td class="audiofile"><audio data-mwtitle="En-us-hard.ogg">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3" type="audio/mpeg" />
      </audio></td>
    </tr></tbody></table></li>
    <li>Rhymes: <span class="IPA">-ɑː(ɹ)d</span></li>
  </ul>
</div>
`;

describe('parseViWiktionary', () => {
  it('extracts POS entries, headword notes, senses, qualifiers, examples, idioms, IPA and US audio while dropping noisy sections', () => {
    const parsed = parseViWiktionary(VI_HARD_HTML);
    expect(parsed).not.toBeNull();
    expect(parsed!.ipa).toEqual([{ label: null, text: '/ˈhɑːrd/' }]);
    expect(parsed!.audio).toEqual({
      us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3',
    });
    expect(parsed!.inflectionOf).toBeNull();
    expect(parsed!.entries).toEqual([
      {
        partOfSpeech: 'Tính từ',
        headwordNote: 'so sánh hơn harder, so sánh nhất hardest',
        senses: [
          {
            text: 'Cứng, rắn.',
            examples: [{ text: 'hard as steel', translation: 'rắn như thép' }],
          },
          {
            qualifier: 'Từ Mỹ, nghĩa Mỹ',
            text: 'Rắn chắc, cứng cáp.',
            examples: [{ text: 'hard muscles', translation: 'bắp thịt rắn chắc' }],
          },
        ],
        idioms: [
          { phrase: 'hard and fast', meaning: 'Cứng rắn, chặt chẽ (nguyên tắc, luật lệ...).' },
          { phrase: 'hard as nails', meaning: 'Xem nail' },
        ],
      },
      {
        partOfSpeech: 'Phó từ',
        senses: [{ text: 'Hết sức, cố gắng.', examples: [] }],
        idioms: [],
      },
    ]);
  });

  it('stops before non-English <h2> sections and ignores images and non-Wikimedia audio URLs (Review Focus #4)', () => {
    const parsed = parseViWiktionary(VI_WATER_MULTI_LANG_HTML);
    expect(parsed).not.toBeNull();
    expect(parsed!.entries.map((e) => e.partOfSpeech)).toEqual(['Danh từ', 'Ngoại động từ']);
    expect(parsed!.entries[0]!.senses[0]!.text).toBe('Nước.');
    expect(parsed!.audio).toEqual({});
  });

  it('labels UK and US IPA, keeps combined Anh/Mỹ unlabeled, and ignores rhyme lines', () => {
    const parsed = parseViWiktionary(VI_AWESOME_IPA_HTML);
    expect(parsed!.ipa).toEqual([
      { label: 'uk', text: '/ˈɔː.səm/' },
      { label: 'us', text: '/ˈɔ.səm/' },
    ]);
  });

  it('handles Unicode diacritics in standalone (Anh, Mỹ) and (Hoa Kỳ) without En-us filename hints', () => {
    const html = `
      <div class="mw-parser-output">
        <div class="mw-heading mw-heading2"><h2>Tiếng Anh</h2></div>
        <div class="mw-heading mw-heading3"><h3>Cách phát âm</h3></div>
        <ul><li>(Anh, Mỹ) IPA: <span class="IPA">/tɛst/</span></li></ul>
        <table class="audiotable"><tbody><tr>
          <td class="audiolinkinfo">Hoa Kỳ</td>
          <td class="audiofile"><audio data-mwtitle="LL-Q1860_(eng)-Speaker-test.wav">
            <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/1/12/LL-Q1860_%28eng%29-Speaker-test.wav/LL-Q1860_%28eng%29-Speaker-test.wav.mp3" type="audio/mpeg" />
          </audio></td>
        </tr></tbody></table>
        <div class="mw-heading mw-heading3"><h3>Danh từ</h3></div>
        <ol><li>Bài kiểm tra.</li></ol>
      </div>
    `;
    const parsed = parseViWiktionary(html)!;
    expect(parsed.ipa).toEqual([{ label: null, text: '/tɛst/' }]);
    expect(parsed.audio).toEqual({
      us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/1/12/LL-Q1860_%28eng%29-Speaker-test.wav/LL-Q1860_%28eng%29-Speaker-test.wav.mp3',
    });
  });

  it('parses multi-etymology Từ nguyên 1 sections and Module:usex (.h-usage-example) examples without duplication', () => {
    const html = `
      <div class="mw-parser-output">
        <div class="mw-heading mw-heading2"><h2>Tiếng Anh</h2></div>
        <div class="mw-heading mw-heading3"><h3>Từ nguyên 1</h3></div>
        <p>Từ tiếng Anh cổ.</p>
        <div class="mw-heading mw-heading4"><h4>Cách phát âm</h4></div>
        <ul><li>IPA: <span class="IPA">/liːd/</span></li></ul>
        <div class="mw-heading mw-heading4"><h4>Động từ</h4></div>
        <ol>
          <li>Dẫn đầu.
            <dl><dd><div class="h-usage-example"><i class="Latn mention e-example" lang="en">She <b>leads</b> the team.</i><dl><dd><span class="e-translation">Cô ấy dẫn dắt đội.</span></dd></dl></div></dd></dl>
          </li>
          <li>Chỉ huy.
            <dl><dd><span class="h-usage-example"><i class="e-example">to lead a march</i> ― <span class="e-translation">dẫn đầu cuộc diễu hành</span></span></dd></dl>
          </li>
        </ol>
        <div class="mw-heading mw-heading5"><h5>Thành ngữ</h5></div>
        <ul><li><b>lead the way</b>: Mở đường.</li></ul>
      </div>
    `;
    const parsed = parseViWiktionary(html)!;
    expect(parsed.ipa).toEqual([{ label: null, text: '/liːd/' }]);
    expect(parsed.entries).toEqual([
      {
        partOfSpeech: 'Động từ',
        senses: [
          {
            text: 'Dẫn đầu.',
            examples: [{ text: 'She leads the team.', translation: 'Cô ấy dẫn dắt đội.' }],
          },
          {
            text: 'Chỉ huy.',
            examples: [{ text: 'to lead a march', translation: 'dẫn đầu cuộc diễu hành' }],
          },
        ],
        idioms: [{ phrase: 'lead the way', meaning: 'Mở đường.' }],
      },
    ]);
  });

  it('detects inflectional stub pages via .form-of-definition-link and .use-with-mention', () => {
    expect(parseViWiktionary(VI_ANSWERED_HTML)?.inflectionOf).toBe('answer');
    expect(parseViWiktionary(VI_WALKED_HTML)?.inflectionOf).toBe('walk');
  });

  it('returns null when the page has no Tiếng Anh section', () => {
    const frOnly = '<div class="mw-parser-output"><div class="mw-heading mw-heading2"><h2>Tiếng Pháp</h2></div></div>';
    expect(parseViWiktionary(frOnly)).toBeNull();
  });
});

describe('findEnPronunciationSection', () => {
  it('picks the first Pronunciation subsection inside English and ignores other languages', () => {
    const toc = {
      parse: {
        tocdata: {
          sections: [
            { tocLevel: 1, hLevel: 2, line: 'Translingual', number: '1', index: '1' },
            { tocLevel: 2, hLevel: 3, line: 'Pronunciation', number: '1.1', index: '2' },
            { tocLevel: 1, hLevel: 2, line: 'English', number: '2', index: '3' },
            { tocLevel: 2, hLevel: 3, line: 'Etymology 1', number: '2.1', index: '4' },
            { tocLevel: 3, hLevel: 4, line: 'Pronunciation', number: '2.1.1', index: '5' },
            { tocLevel: 1, hLevel: 2, line: 'Dutch', number: '3', index: '9' },
            { tocLevel: 2, hLevel: 3, line: 'Pronunciation', number: '3.1', index: '10' },
          ],
        },
      },
    };
    expect(findEnPronunciationSection(toc)).toBe('5');
  });

  it('returns null when English has no Pronunciation section', () => {
    const toc = {
      parse: {
        tocdata: {
          sections: [
            { tocLevel: 1, hLevel: 2, line: 'English', number: '1', index: '1' },
            { tocLevel: 2, hLevel: 3, line: 'Noun', number: '1.1', index: '2' },
            { tocLevel: 1, hLevel: 2, line: 'French', number: '2', index: '3' },
            { tocLevel: 2, hLevel: 3, line: 'Pronunciation', number: '2.1', index: '4' },
          ],
        },
      },
    };
    expect(findEnPronunciationSection(toc)).toBeNull();
  });
});

describe('parseEnPronunciation', () => {
  it('extracts UK and US IPA and prefers .mp3 Wikimedia Commons audio sources', () => {
    expect(parseEnPronunciation(EN_PRONUNCIATION_HTML)).toEqual({
      ipa: [
        { label: 'uk', text: '/hɑːd/' },
        { label: 'us', text: '/hɑɹd/' },
      ],
      audio: {
        uk: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ad/LL-Q1860_%28eng%29-Vealhurl-hard.wav/LL-Q1860_%28eng%29-Vealhurl-hard.wav.mp3',
        us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3',
      },
    });
  });
});

describe('parseEnDefinitions', () => {
  it('parses English REST definitions, skips empty definitions, strips HTML links, and extracts examples', () => {
    const json = {
      en: [
        {
          partOfSpeech: 'Noun',
          language: 'English',
          definitions: [
            { definition: '' },
            {
              definition: 'An <a href="/wiki/audio">audio</a> program delivered over the <a href="/wiki/Internet">Internet</a>.',
              parsedExamples: [{ example: 'I listen to a daily <b>podcast</b>.' }],
            },
          ],
        },
        {
          partOfSpeech: 'Verb',
          language: 'English',
          definitions: [{ definition: 'To distribute a podcast.' }],
        },
      ],
    };
    expect(parseEnDefinitions(json)).toEqual({
      inflectionOf: null,
      entries: [
        {
          partOfSpeech: 'noun',
          senses: [
            {
              text: 'An audio program delivered over the Internet.',
              examples: [{ text: 'I listen to a daily podcast.' }],
            },
          ],
          idioms: [],
        },
        {
          partOfSpeech: 'verb',
          senses: [{ text: 'To distribute a podcast.', examples: [] }],
          idioms: [],
        },
      ],
    });
  });

  it('sets inflectionOf in parseEnDefinitions only when all senses are inflectional', () => {
    const pureInflection = {
      en: [
        {
          partOfSpeech: 'Verb',
          language: 'English',
          definitions: [
            {
              definition:
                '<span class="form-of-definition use-with-mention">simple past of <span class="form-of-definition-link"><i class="Latn mention" lang="en"><a href="/wiki/walk#English" title="walk">walk</a></i></span></span>',
            },
          ],
        },
      ],
    };
    expect(parseEnDefinitions(pureInflection)?.inflectionOf).toBe('walk');

    const lemmaWithObsoleteFormOf = {
      en: [
        {
          partOfSpeech: 'Noun',
          language: 'English',
          definitions: [{ definition: 'Skillful creative activity.' }],
        },
        {
          partOfSpeech: 'Verb',
          language: 'English',
          definitions: [
            {
              definition:
                '<span class="form-of-definition use-with-mention">archaic second-person singular present of <span class="form-of-definition-link"><a href="/wiki/be#English" title="be">be</a></span></span>',
            },
          ],
        },
      ],
    };
    expect(parseEnDefinitions(lemmaWithObsoleteFormOf)?.inflectionOf).toBeNull();
  });

  it('returns null when there is no non-empty English entry', () => {
    expect(parseEnDefinitions({})).toBeNull();
    expect(parseEnDefinitions({ fr: [] })).toBeNull();
  });
});

describe('isWordInfo', () => {
  const valid: WordInfo = {
    word: 'hard',
    sourceLang: 'vi',
    sourceUrl: 'https://vi.wiktionary.org/wiki/hard#Tiếng_Anh',
    ipa: [{ label: 'uk', text: '/hɑːd/' }],
    audio: { us: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/7/78/En-us-hard.ogg/En-us-hard.ogg.mp3' },
    entries: [
      {
        partOfSpeech: 'Tính từ',
        headwordNote: 'so sánh hơn harder',
        senses: [{ qualifier: 'Từ Mỹ', text: 'Cứng.', examples: [{ text: 'hard rock', translation: 'đá cứng' }] }],
        idioms: [{ phrase: 'hard and fast', meaning: 'Chặt chẽ.' }],
      },
    ],
    base: {
      word: 'hard',
      sourceUrl: 'https://vi.wiktionary.org/wiki/hard#Tiếng_Anh',
      ipa: [],
      entries: [],
    },
  };

  it('accepts valid v2 WordInfo and rejects v1 objects or non-Wikimedia audio URLs', () => {
    expect(isWordInfo(valid)).toBe(true);
    const { base: _, ...withoutBase } = valid;
    expect(isWordInfo(withoutBase)).toBe(true);
    expect(isWordInfo({ word: 'hard', partsOfSpeech: ['noun'], ipa: [], definitions: [] })).toBe(false);
    expect(isWordInfo({ ...withoutBase, audio: { uk: 'https://evil.example/a.mp3' } })).toBe(false);
  });
});
