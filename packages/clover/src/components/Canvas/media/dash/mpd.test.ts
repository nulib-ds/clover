import { fill, readIndex, readMpd, seconds } from "./mpd";

const ADDRESS = "https://example.org/stream/video.mpd";

/** An MPD of one Period around the sets given. */
const mpd = (sets: string, attributes = 'mediaPresentationDuration="PT6S"') =>
  `<?xml version="1.0" encoding="UTF-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" ${attributes}>
  <Period>${sets}</Period>
</MPD>`;

/** Clover's stream fixture (`mcp/e2e/fixtures/stream/video.mpd`): VP9, three parts of 2 s. */
const FIXTURE = mpd(`
  <AdaptationSet contentType="video" mimeType="video/mp4" segmentAlignment="true">
    <SegmentTemplate timescale="1000" duration="2000" startNumber="0"
      initialization="init.mp4" media="part-$Number$.m4s"/>
    <Representation id="video" codecs="vp09.00.10.08" bandwidth="61840" width="160" height="120"/>
  </AdaptationSet>`);

describe("readMpd", () => {
  it("reads a SegmentTemplate by number: each segment's address and time", () => {
    const { duration, video, audio, text } = readMpd(FIXTURE, ADDRESS);
    expect(duration).toBe(6);
    expect(audio).toEqual([]);
    expect(text).toEqual([]);
    const [{ representations, main }] = video;
    expect(main).toBe(false);
    const [representation] = representations;
    expect(representation).toMatchObject({
      id: "video",
      type: 'video/mp4; codecs="vp09.00.10.08"',
      bandwidth: 61840,
      width: 160,
      offset: 0,
      init: { url: "https://example.org/stream/init.mp4" },
    });
    expect(representation.segments!()).toEqual([
      { url: "https://example.org/stream/part-0.m4s", start: 0, end: 2 },
      { url: "https://example.org/stream/part-1.m4s", start: 2, end: 4 },
      { url: "https://example.org/stream/part-2.m4s", start: 4, end: 6 },
    ]);
  });

  it("reads a SegmentTimeline by time, video and audio apart, as a Wowza server writes them", () => {
    const { duration, video, audio } = readMpd(
      mpd(
        `
      <AdaptationSet id="0" mimeType="video/mp4" maxWidth="480" maxHeight="360" segmentAlignment="true">
        <SegmentTemplate presentationTimeOffset="0" timescale="90000"
          media="chunk_ctvideo_rid$RepresentationID$_cs$Time$_mpd.m4s"
          initialization="chunk_ctvideo_rid$RepresentationID$_cinit_mpd.m4s">
          <SegmentTimeline>
            <S t="0" d="900000" r="16"/>
            <S d="153600"/>
          </SegmentTimeline>
        </SegmentTemplate>
        <Representation id="p0va0br363000" codecs="avc1.4d401e" width="480" height="360" bandwidth="363000"/>
      </AdaptationSet>
      <AdaptationSet id="1" mimeType="audio/mp4" lang="ita" segmentAlignment="true">
        <SegmentTemplate presentationTimeOffset="0" timescale="48000"
          media="chunk_ctaudio_rid$RepresentationID$_cs$Time$_mpd.m4s"
          initialization="chunk_ctaudio_rid$RepresentationID$_cinit_mpd.m4s">
          <SegmentTimeline>
            <S t="0" d="480000" r="16"/>
            <S d="81920"/>
          </SegmentTimeline>
        </SegmentTemplate>
        <Representation id="p0aa0br96000" codecs="mp4a.40.2" audioSamplingRate="48000" bandwidth="96000"/>
      </AdaptationSet>`,
        'mediaPresentationDuration="PT2M51.7066S"',
      ),
      "https://cdn.example.org/vod/film.mp4/manifest.mpd",
    );
    expect(duration).toBeCloseTo(171.7066);
    const [pictures] = video[0].representations;
    expect(pictures.init?.url).toBe(
      "https://cdn.example.org/vod/film.mp4/chunk_ctvideo_ridp0va0br363000_cinit_mpd.m4s",
    );
    const segments = pictures.segments!();
    expect(segments).toHaveLength(18);
    expect(segments[1]).toEqual({
      url: "https://cdn.example.org/vod/film.mp4/chunk_ctvideo_ridp0va0br363000_cs900000_mpd.m4s",
      start: 10,
      end: 20,
    });
    expect(segments[17].end).toBeCloseTo(171.7066);
    // Its language as BCP 47 writes it, where the MPD writes ISO 639-2's.
    expect(audio).toMatchObject([{ lang: "it", described: false }]);
    expect(audio[0].representations[0].type).toBe(
      'audio/mp4; codecs="mp4a.40.2"',
    );
    expect(audio[0].representations[0].segments!()).toHaveLength(18);
  });

  it("repeats a timeline's entry to the next entry's time, else to the end of the Period", () => {
    const timeline = (entries: string) =>
      readMpd(
        mpd(
          `<AdaptationSet mimeType="video/mp4">
            <SegmentTemplate timescale="1" media="$Time$.m4s">
              <SegmentTimeline>${entries}</SegmentTimeline>
            </SegmentTemplate>
            <Representation id="v" codecs="avc1.4d401e" bandwidth="1"/>
          </AdaptationSet>`,
          'mediaPresentationDuration="PT7S"',
        ),
        ADDRESS,
      ).video[0].representations[0].segments!().map(({ start, end }) => [
        start,
        end,
      ]);
    expect(timeline('<S t="0" d="2" r="-1"/>')).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
    ]);
    expect(timeline('<S t="0" d="2" r="-1"/><S t="4" d="3"/>')).toEqual([
      [0, 2],
      [2, 4],
      [4, 7],
    ]);
  });

  it("places media whose own times begin later on the presentation's, by its offset", () => {
    const [representation] = readMpd(
      mpd(`<AdaptationSet mimeType="video/mp4">
        <SegmentTemplate timescale="1000" presentationTimeOffset="10000" media="$Time$.m4s">
          <SegmentTimeline><S t="10000" d="3000" r="1"/></SegmentTimeline>
        </SegmentTemplate>
        <Representation id="v" codecs="avc1.4d401e" bandwidth="1"/>
      </AdaptationSet>`),
      ADDRESS,
    ).video[0].representations;
    expect(representation.offset).toBe(-10);
    expect(representation.segments!()).toEqual([
      { url: "https://example.org/stream/10000.m4s", start: 0, end: 3 },
      { url: "https://example.org/stream/13000.m4s", start: 3, end: 6 },
    ]);
  });

  it("reads a SegmentBase as its segment index and the initialization before it", () => {
    const representations = (base: string) =>
      readMpd(
        mpd(`<AdaptationSet mimeType="audio/mp4" lang="en">
          <Representation id="a" codecs="opus" bandwidth="96000">
            <BaseURL>audio-en.mp4</BaseURL>
            ${base}
          </Representation>
        </AdaptationSet>`),
        ADDRESS,
      ).audio[0].representations[0];
    const url = "https://example.org/stream/audio-en.mp4";
    expect(
      representations(
        '<SegmentBase indexRange="800-999"><Initialization range="0-799"/></SegmentBase>',
      ),
    ).toMatchObject({
      index: { url, range: [800, 999] },
      init: { url, range: [0, 799] },
    });
    expect(
      representations('<SegmentBase indexRange="700-899"/>'),
    ).toMatchObject({
      index: { url, range: [700, 899] },
      init: { url, range: [0, 699] },
    });
  });

  it("reads a SegmentList, each segment's part of its file where it names one", () => {
    const [representation] = readMpd(
      mpd(`<AdaptationSet mimeType="video/mp4">
        <SegmentList timescale="1" duration="4">
          <Initialization sourceURL="init.mp4"/>
          <SegmentURL media="a.m4s"/>
          <SegmentURL media="b.m4s" mediaRange="100-199"/>
        </SegmentList>
        <Representation id="v" codecs="avc1.4d401e" bandwidth="1"/>
      </AdaptationSet>`),
      ADDRESS,
    ).video[0].representations;
    expect(representation.init).toEqual({
      url: "https://example.org/stream/init.mp4",
      range: undefined,
    });
    expect(representation.segments!()).toEqual([
      {
        url: "https://example.org/stream/a.m4s",
        range: undefined,
        start: 0,
        end: 4,
      },
      {
        url: "https://example.org/stream/b.m4s",
        range: [100, 199],
        start: 4,
        end: 8,
      },
    ]);
  });

  it("takes each address from the BaseURL at every level, and each attribute from the nearest level", () => {
    const [low, high] = readMpd(
      `<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="PT4S">
        <BaseURL>https://cdn.example.org/media/</BaseURL>
        <Period>
          <BaseURL>film/</BaseURL>
          <SegmentTemplate timescale="1" duration="2" media="$RepresentationID$/$Number%03d$.m4s"/>
          <AdaptationSet mimeType="video/mp4" codecs="avc1.4d401e">
            <BaseURL>video/</BaseURL>
            <Representation id="720" bandwidth="2000000" width="1280"/>
            <Representation id="360" bandwidth="500000" width="640">
              <SegmentTemplate startNumber="7"/>
            </Representation>
          </AdaptationSet>
        </Period>
      </MPD>`,
      ADDRESS,
    ).video[0].representations;
    // Lowest bandwidth first.
    expect(low.id).toBe("360");
    expect(low.type).toBe('video/mp4; codecs="avc1.4d401e"');
    expect(low.segments!().map(({ url }) => url)).toEqual([
      "https://cdn.example.org/media/film/video/360/007.m4s",
      "https://cdn.example.org/media/film/video/360/008.m4s",
    ]);
    expect(high.segments!()[0].url).toBe(
      "https://cdn.example.org/media/film/video/720/001.m4s",
    );
  });

  it("leaves out protected media and sets it is told it may not play, but not a color scheme", () => {
    const { video } = readMpd(
      mpd(`
        <AdaptationSet mimeType="video/mp4">
          <ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011" value="cenc"/>
          <SegmentTemplate timescale="1" duration="2" media="drm-$Number$.m4s"/>
          <Representation id="drm" codecs="avc1.4d401e" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="video/mp4">
          <EssentialProperty schemeIdUri="http://dashif.org/guidelines/trickmode" value="1"/>
          <SegmentTemplate timescale="1" duration="2" media="trick-$Number$.m4s"/>
          <Representation id="trick" codecs="avc1.4d401e" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="video/mp4">
          <EssentialProperty schemeIdUri="urn:mpeg:mpegB:cicp:TransferCharacteristics" value="16"/>
          <SegmentTemplate timescale="1" duration="2" media="$RepresentationID$-$Number$.m4s"/>
          <Representation id="hdr" codecs="hvc1.2.4.L120.90" bandwidth="2"/>
          <Representation id="locked" codecs="hvc1.2.4.L120.90" bandwidth="1">
            <ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011"/>
          </Representation>
        </AdaptationSet>`),
      ADDRESS,
    );
    expect(
      video.map((track) => track.representations.map(({ id }) => id)),
    ).toEqual([["hdr"]]);
  });

  it("finds the main video, the audio's languages and the audio that describes", () => {
    const { video, audio } = readMpd(
      mpd(`
        <AdaptationSet mimeType="video/mp4">
          <Role schemeIdUri="urn:mpeg:dash:role:2011" value="alternate"/>
          <SegmentTemplate timescale="1" duration="2" media="alt-$Number$.m4s"/>
          <Representation id="alt" codecs="avc1.4d401e" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="video/mp4">
          <Role schemeIdUri="urn:mpeg:dash:role:2011" value="main"/>
          <SegmentTemplate timescale="1" duration="2" media="main-$Number$.m4s"/>
          <Representation id="main" codecs="avc1.4d401e" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="audio/mp4" lang="en">
          <SegmentTemplate timescale="1" duration="2" media="en-$Number$.m4s"/>
          <Representation id="en" codecs="mp4a.40.2" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="audio/mp4" lang="en">
          <Accessibility schemeIdUri="urn:tva:metadata:cs:AudioPurposeCS:2007" value="1"/>
          <SegmentTemplate timescale="1" duration="2" media="en-ad-$Number$.m4s"/>
          <Representation id="en-ad" codecs="mp4a.40.2" bandwidth="1"/>
        </AdaptationSet>
        <AdaptationSet mimeType="audio/mp4" lang="it">
          <Role schemeIdUri="urn:mpeg:dash:role:2011" value="description"/>
          <SegmentTemplate timescale="1" duration="2" media="it-ad-$Number$.m4s"/>
          <Representation id="it-ad" codecs="mp4a.40.2" bandwidth="1"/>
        </AdaptationSet>`),
      ADDRESS,
    );
    expect(video.map(({ main }) => main)).toEqual([false, true]);
    expect(audio.map(({ lang, described }) => [lang, described])).toEqual([
      ["en", false],
      ["en", true],
      ["it", true],
    ]);
  });

  it("lists its captions and subtitles, one track a set: files whole, and WebVTT or TTML in MP4 segments", () => {
    const { text } = readMpd(
      FIXTURE.replace(
        "</Period>",
        `<AdaptationSet contentType="text" mimeType="text/vtt" lang="en">
          <Role schemeIdUri="urn:mpeg:dash:role:2011" value="caption"/>
          <Representation id="cc-en" bandwidth="256"><BaseURL>captions-en.vtt</BaseURL></Representation>
        </AdaptationSet>
        <AdaptationSet contentType="text" mimeType="text/vtt" lang="ita" label="Italiano">
          <Representation id="sub-it" bandwidth="256"><BaseURL>subs/it.vtt</BaseURL></Representation>
          <Representation id="sub-it-again" bandwidth="512"><BaseURL>subs/it-again.vtt</BaseURL></Representation>
        </AdaptationSet>
        <AdaptationSet mimeType="application/ttml+xml" lang="ger">
          <Representation id="sub-de" bandwidth="256"><BaseURL>subs/de.ttml</BaseURL></Representation>
        </AdaptationSet>
        <AdaptationSet contentType="text" mimeType="application/mp4" codecs="wvtt" lang="fr">
          <SegmentTemplate timescale="1" duration="2" media="fr-$Number$.m4s"/>
          <Representation id="sub-fr" bandwidth="256"/>
        </AdaptationSet>
        <AdaptationSet mimeType="application/mp4" lang="spa">
          <Accessibility schemeIdUri="urn:tva:metadata:cs:AudioPurposeCS:2007" value="2"/>
          <SegmentTemplate timescale="1000" duration="2000" startNumber="0" initialization="es/init.mp4" media="es/$Number$.m4s"/>
          <Representation id="cc-es" codecs="stpp.ttml.im1t" bandwidth="256"/>
        </AdaptationSet>
        <AdaptationSet contentType="text" mimeType="text/vtt" lang="ja">
          <SegmentTemplate timescale="1" duration="2" media="ja-$Number$.vtt"/>
          <Representation id="sub-ja" bandwidth="256"/>
        </AdaptationSet>
        <AdaptationSet contentType="text" mimeType="image/png" lang="ko">
          <Representation id="sub-ko" bandwidth="256"><BaseURL>subs/ko.png</BaseURL></Representation>
        </AdaptationSet>
        </Period>`,
      ),
      ADDRESS,
    );
    expect(
      text.map((each) =>
        "representation" in each
          ? {
              ...each,
              representation: {
                id: each.representation.id,
                type: each.representation.type,
                init: each.representation.init,
                segments: each.representation.segments?.().slice(0, 2),
              },
            }
          : each,
      ),
    ).toEqual([
      {
        format: "vtt",
        url: "https://example.org/stream/captions-en.vtt",
        kind: "captions",
        lang: "en",
        label: undefined,
      },
      {
        format: "vtt",
        url: "https://example.org/stream/subs/it.vtt",
        kind: "subtitles",
        lang: "it",
        label: "Italiano",
      },
      {
        format: "ttml",
        url: "https://example.org/stream/subs/de.ttml",
        kind: "subtitles",
        lang: "de",
        label: undefined,
      },
      {
        format: "wvtt",
        kind: "subtitles",
        lang: "fr",
        label: undefined,
        representation: {
          id: "sub-fr",
          type: 'application/mp4; codecs="wvtt"',
          init: undefined,
          segments: [
            { url: "https://example.org/stream/fr-1.m4s", start: 0, end: 2 },
            { url: "https://example.org/stream/fr-2.m4s", start: 2, end: 4 },
          ],
        },
      },
      {
        format: "stpp",
        kind: "captions",
        lang: "es",
        label: undefined,
        representation: {
          id: "cc-es",
          type: 'application/mp4; codecs="stpp.ttml.im1t"',
          init: { url: "https://example.org/stream/es/init.mp4" },
          segments: [
            { url: "https://example.org/stream/es/0.m4s", start: 0, end: 2 },
            { url: "https://example.org/stream/es/1.m4s", start: 2, end: 4 },
          ],
        },
      },
    ]);
  });

  it("finds the CEA-608 channels a video says it carries, by name or by language alone", () => {
    const withCaptions = (value: string, where = "set") => {
      const accessibility = `<Accessibility schemeIdUri="urn:scte:dash:cc:cea-608:2015" value="${value}"/>`;
      const [{ captions }] = readMpd(
        mpd(`<AdaptationSet mimeType="video/mp4">
          ${where === "set" ? accessibility : ""}
          <SegmentTemplate timescale="1" duration="2" media="v-$Number$.m4s"/>
          <Representation id="v" codecs="avc1.4d401e" bandwidth="1">${where === "set" ? "" : accessibility}</Representation>
        </AdaptationSet>`),
        ADDRESS,
      ).video;
      return captions;
    };
    expect(withCaptions("CC1=eng;CC3=spa")).toEqual([
      { channel: 1, lang: "en" },
      { channel: 3, lang: "es" },
    ]);
    expect(withCaptions("CC2=fre", "representation")).toEqual([
      { channel: 2, lang: "fr" },
    ]);
    // Two languages alone are CC1 and CC3, as two languages in one field's channels cannot be.
    expect(withCaptions("eng;spa")).toEqual([
      { channel: 1, lang: "en" },
      { channel: 3, lang: "es" },
    ]);
    expect(withCaptions("eng")).toEqual([{ channel: 1, lang: "en" }]);
    expect(withCaptions("CC1;CC5=eng")).toEqual([
      { channel: 1, lang: undefined },
    ]);
    expect(readMpd(FIXTURE, ADDRESS).video[0].captions).toBeUndefined();
  });

  it("refuses what it does not play, saying why", () => {
    expect(() =>
      readMpd("<html><body>Not found</body></html>", ADDRESS),
    ).toThrow("not an MPD");
    expect(() => readMpd("<MPD><Period>", ADDRESS)).toThrow("not an MPD");
    expect(() =>
      readMpd(FIXTURE.replace('type="static"', 'type="dynamic"'), ADDRESS),
    ).toThrow("a live stream");
    expect(() =>
      readMpd(
        FIXTURE.replace("</Period>", "</Period><Period></Period>"),
        ADDRESS,
      ),
    ).toThrow("2 periods");
    expect(() =>
      readMpd(FIXTURE.replace('mediaPresentationDuration="PT6S"', ""), ADDRESS),
    ).toThrow("no duration");
    expect(() =>
      readMpd(
        FIXTURE.replace(
          "<SegmentTemplate",
          '<ContentProtection schemeIdUri="urn:mpeg:dash:mp4protection:2011"/><SegmentTemplate',
        ),
        ADDRESS,
      ),
    ).toThrow("no video this player may play");
    expect(() => readMpd(mpd(""), ADDRESS)).toThrow("no video or audio");
  });
});

describe("seconds", () => {
  it("reads a duration as DASH writes one", () => {
    expect(seconds("PT2M55.04S")).toBeCloseTo(175.04);
    expect(seconds("PT1H")).toBe(3600);
    expect(seconds("P1DT1S")).toBe(86401);
    expect(seconds("PT0S")).toBe(0);
    expect(seconds("ten seconds")).toBeUndefined();
    expect(seconds(null)).toBeUndefined();
  });
});

describe("fill", () => {
  it("fills a segment's template, each value at its width", () => {
    expect(
      fill("$RepresentationID$/$Number%05d$-$Time$-$Bandwidth$.m4s", {
        RepresentationID: "v1",
        Number: 42,
        Time: 90000,
        Bandwidth: 363000,
      }),
    ).toBe("v1/00042-90000-363000.m4s");
    expect(fill("cost$$-$Unknown$.m4s", {})).toBe("cost$-$Unknown$.m4s");
  });
});

/** A segment index (`sidx`) of `version`, its references each `[size, duration]`, in a timescale of 1000. */
function sidx(
  references: Array<[number, number]>,
  { version = 0, first = 0, time = 0, nested = false } = {},
) {
  const head = version ? 40 : 32;
  const bytes = new Uint8Array(head + references.length * 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, bytes.length);
  bytes.set(
    [..."sidx"].map((letter) => letter.charCodeAt(0)),
    4,
  );
  bytes[8] = version;
  view.setUint32(16, 1000);
  let p = 20;
  if (version) {
    view.setUint32(p + 4, time);
    view.setUint32(p + 12, first);
    p += 16;
  } else {
    view.setUint32(p, time);
    view.setUint32(p + 4, first);
    p += 8;
  }
  view.setUint16(p + 2, references.length);
  p += 4;
  for (const [size, duration] of references) {
    view.setUint32(p, (nested ? 0x80000000 : 0) | size);
    view.setUint32(p + 4, duration);
    p += 12;
  }
  return bytes;
}

describe("readIndex", () => {
  const url = "https://example.org/stream/audio-en.mp4";

  it("lists each segment's bytes in the file, after the index, and its time", () => {
    const index = sidx(
      [
        [5000, 2000],
        [4000, 1500],
      ],
      { first: 10 },
    );
    expect(readIndex(index, 800, url, 0)).toEqual([
      { url, range: [866, 5865], start: 0, end: 2 },
      { url, range: [5866, 9865], start: 2, end: 3.5 },
    ]);
  });

  it("reads 64-bit times and offsets, after any other box, on the presentation's time", () => {
    const free = new Uint8Array([0, 0, 0, 8, 102, 114, 101, 101]);
    const index = sidx([[100, 1000]], { version: 1, time: 5000 });
    const bytes = new Uint8Array(free.length + index.length);
    bytes.set(free);
    bytes.set(index, free.length);
    expect(readIndex(bytes, 0, url, -5)).toEqual([
      { url, range: [60, 159], start: 0, end: 1 },
    ]);
  });

  it("refuses an index of indexes, and bytes with none", () => {
    expect(() =>
      readIndex(sidx([[100, 1000]], { nested: true }), 0, url, 0),
    ).toThrow("an index of indexes");
    expect(() => readIndex(new Uint8Array(16), 0, url, 0)).toThrow(
      "no segment index",
    );
  });
});
