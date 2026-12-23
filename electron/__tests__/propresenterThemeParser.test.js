import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  parseProtoFields,
  getAllFields,
  getField,
  decodeUuid,
  buildFontFamilyStack,
  mapFontWeight,
  looksLikeBibleSlide,
  parseProPathsContent,
  parseRtfMetadata,
  decodeTextElement,
  decodeMediaVideoProperties,
  extractUrlFields,
  isLocalProPresenterHost,
  resolveSlideTheme
} = require("../propresenterThemeParser.cjs");

describe("propresenterThemeParser", () => {
  it("parses protobuf varint and length-delimited fields accurately", () => {
    // Field 1 (varint = 150 -> 0x08 0x96 0x01) + Field 2 (string "abc" -> 0x12 0x03 0x61 0x62 0x63)
    const buf = Buffer.from([0x08, 0x96, 0x01, 0x12, 0x03, 0x61, 0x62, 0x63]);
    const fields = parseProtoFields(buf);

    expect(getField(fields, 1)).toEqual({ fn: 1, wt: 0, val: 150 });
    expect(getField(fields, 2).val.toString("utf8")).toBe("abc");
    expect(getAllFields(fields, 1)).toEqual([{ fn: 1, wt: 0, val: 150 }]);
    expect(getField(fields, 99)).toBeNull();
  });

  it("decodes UUID buffers from nested protobuf field 1 or raw string", () => {
    // Field 1 (tag 0x0a) length 4, "uuid"
    const nested = Buffer.from([0x0a, 0x04, 0x75, 0x75, 0x69, 0x64]);
    expect(decodeUuid(nested)).toBe("uuid");
    expect(decodeUuid(Buffer.from("RAW-UUID", "utf8"))).toBe("raw-uuid");
    expect(decodeUuid(null)).toBe("");
  });

  it("prioritizes spaced DirectWrite/CoreText font names including acronyms", () => {
    const berlin = buildFontFamilyStack("BerlinSansFBDemi-Bold", "BerlinSansFBDemi-Bold");
    expect(berlin.startsWith('"Berlin Sans FB Demi",')).toBe(true);
    expect(berlin).toContain('"Berlin Sans FB"');

    const britannic = buildFontFamilyStack("BritannicBold", "BritannicBold");
    expect(britannic.startsWith('"Britannic Bold",')).toBe(true);

    // Trust explicit styleName from ProPresenter protobuf so Britannic Bold (Regular) stays 400
    // while Berlin Sans FB Demi (Bold) stays 700 matching Windows DirectWrite OS/2 weight classes.
    expect(mapFontWeight("Regular", false, "BritannicBold")).toBe(400);
    expect(mapFontWeight("Bold", true, "BerlinSansFBDemi-Bold")).toBe(700);
    expect(mapFontWeight("SemiBold", false, "Montserrat-SemiBold")).toBe(600);
    expect(mapFontWeight("", false, "Arial-Bold")).toBe(700);
  });

  it("detects Bible slides regardless of reference line position or separator", () => {
    expect(looksLikeBibleSlide("", "Matius 1:1-25\r1Inilah silsilah")).toBe(true);
    expect(looksLikeBibleSlide("", "16Karena begitu besar kasih Allah\u001FYohanes 3:16")).toBe(true);
    expect(looksLikeBibleSlide("", "09:00\nIbadah dimulai")).toBe(false);
    expect(looksLikeBibleSlide("C:\\ProPresenter\\Song.pro", "Matius 1:1")).toBe(false);
  });

  it("parses PathSettings.proPaths across classic ProPresenter 7 and newer Workspaces formats", () => {
    const classic = `Base=D:\\Gereja\\ProPresenter;\nMedia=E:\\WorshipMedia;\n`;
    const parsedClassic = parseProPathsContent(classic);
    expect(parsedClassic.workspaces).toContain("D:\\Gereja\\ProPresenter");
    expect(parsedClassic.mediaDirs).toContain("E:\\WorshipMedia");

    const modern = `SelectedWorkspace=Ibadah Utama;\nWorkspaces=["{\\"Name\\":\\"Default\\",\\"Path\\":\\"C:\\\\\\\\Users\\\\\\\\A\\\\\\\\Documents\\\\\\\\ProPresenter\\"}","{\\"Name\\":\\"Ibadah Utama\\",\\"Path\\":\\"D:\\\\\\\\ProPresenter_Main\\"}"];`;
    const parsedModern = parseProPathsContent(modern);
    expect(parsedModern.workspaces[0]).toBe("D:\\ProPresenter_Main");
    expect(parsedModern.workspaces).toContain("C:\\Users\\A\\Documents\\ProPresenter");
  });

  it("extracts dominant RTF font size and ignores trailing newline size overrides", () => {
    const rtf =
      "{\\rtf1{\\fonttbl\\f0\\fnil Montserrat-Bold;}{\\colortbl;\\red255\\green255\\blue255;}\\qc\\f0\\fs112\\cf1 Kudus Kudus Kudus Tuhan\\par\\fs200 }";
    const meta = parseRtfMetadata(rtf);
    expect(meta.fontSize).toBe(56);
    expect(meta.hasDominantFontSize).toBe(true);
    expect(meta.fontPostscript).toBe("Montserrat-Bold");
    expect(meta.textAlign).toBe("center");
  });

  it("prefers dominant RTF font size over stale attrField size and decodes scale_behavior", () => {
    const encodeVarint = (n) => {
      const out = [];
      let v = n >>> 0;
      while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80);
        v >>>= 7;
      }
      out.push(v);
      return Buffer.from(out);
    };
    const encodeLen = (fn, payloadBuf) =>
      Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(payloadBuf.length), payloadBuf]);
    const encodeDouble = (fn, val) => {
      const b = Buffer.alloc(8);
      b.writeDoubleLE(val, 0);
      return Buffer.concat([encodeVarint((fn << 3) | 1), b]);
    };
    const encodeVarintField = (fn, val) =>
      Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);

    // Font message: field 2 = 96.0 (stale large template size), field 9 = "Arial"
    const fontMsg = Buffer.concat([
      encodeDouble(2, 96),
      encodeLen(9, Buffer.from("Arial", "utf8"))
    ]);
    // Attributes message: field 1 = fontMsg
    const attrMsg = encodeLen(1, fontMsg);
    // RTF with actual edited size 54pt (\fs108)
    const rtf = Buffer.from(
      "{\\rtf1{\\fonttbl\\f0\\fnil Arial;}\\fs108 Haleluya Puji Tuhan}",
      "utf8"
    );
    // Graphics.Text: field 3 = attrMsg, field 5 = rtf, field 7 = scale_behavior (2 = scale-down)
    const textMsg = Buffer.concat([
      encodeLen(3, attrMsg),
      encodeLen(5, rtf),
      encodeVarintField(7, 2)
    ]);

    const decoded = decodeTextElement(textMsg);
    expect(decoded.fontSize).toBe(54);
    expect(decoded.scaleBehavior).toBe("scale-down");
  });

  it("decodes URL local.root enum and identifies local vs remote ProPresenter hosts", () => {
    // LocalRelativePath: field 1 = 7 (USER_VIDEOS), field 2 = "BG/Loop.mp4"
    const localBuf = Buffer.concat([
      Buffer.from([0x08, 0x07]),
      Buffer.from([0x12, 11]),
      Buffer.from("BG/Loop.mp4", "utf8")
    ]);
    // URL: field 4 = localBuf
    const urlBuf = Buffer.concat([Buffer.from([0x22, localBuf.length]), localBuf]);
    const parsed = extractUrlFields(urlBuf);
    expect(parsed.localRoot).toBe(7);
    expect(parsed.relativePath).toBe("BG/Loop.mp4");

    expect(isLocalProPresenterHost("127.0.0.1")).toBe(true);
    expect(isLocalProPresenterHost("localhost")).toBe(true);
    expect(isLocalProPresenterHost("")).toBe(true);
    expect(isLocalProPresenterHost("198.51.100.42")).toBe(false);
  });

  it("decodes Slide Video scale_behavior and real ProPresenter playback/end behavior (T.f12=1 loop vs one-shot V.f4=2)", () => {
    const encodeVarint = (n) => Buffer.from([n & 0x7f]);
    const encodeLen = (fn, payloadBuf) =>
      Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(payloadBuf.length), payloadBuf]);
    const encodeVarintField = (fn, val) =>
      Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);

    // Real ProPresenter one-shot (e.g. BABAK 1-5, 1.1 2.mov):
    // DrawingProperties f1 = 1 (cover), TransportProperties f15 = 3 (with f12 unset), VideoProperties f4 = 2 (clear)
    const drawingCover = encodeVarintField(1, 1);
    const transportOneShot = encodeVarintField(15, 3);
    const innerVideoOneShot = encodeVarintField(4, 2);
    const videoPropsOneShot = Buffer.concat([
      encodeLen(1, drawingCover),
      encodeLen(3, transportOneShot),
      encodeLen(4, innerVideoOneShot)
    ]);
    const mediaFieldsOneShot = parseProtoFields(encodeLen(6, videoPropsOneShot));
    expect(decodeMediaVideoProperties(mediaFieldsOneShot)).toEqual({
      objectFit: "cover",
      loop: false,
      clearOnEnd: true
    });

    // Real ProPresenter looping video (e.g. 1.2 2.mov & Media Playlist loops):
    // TransportProperties f12 = 1 (LOOP) AND f15 = 3 must STILL resolve as loop=true, clearOnEnd=false
    const transportLoop = Buffer.concat([
      encodeVarintField(12, 1),
      encodeVarintField(15, 3)
    ]);
    const videoPropsLoop = encodeLen(3, transportLoop);
    const mediaFieldsLoop = parseProtoFields(encodeLen(6, videoPropsLoop));
    expect(decodeMediaVideoProperties(mediaFieldsLoop)).toEqual({
      objectFit: "contain",
      loop: true,
      clearOnEnd: false
    });

    // Empty transport defaults to non-loop without auto-clear
    const mediaFieldsEmpty = parseProtoFields(encodeLen(6, encodeLen(3, Buffer.alloc(0))));
    expect(decodeMediaVideoProperties(mediaFieldsEmpty)).toEqual({
      objectFit: "contain",
      loop: false,
      clearOnEnd: false
    });
  });

  it("decodes ProPresenter paragraph lineSpacing, paragraphSpacing, and RTF spacing tags", () => {
    const encodeVarint = (n) => {
      const out = [];
      let v = n >>> 0;
      while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80);
        v >>>= 7;
      }
      out.push(v);
      return Buffer.from(out);
    };
    const encodeLen = (fn, payloadBuf) =>
      Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(payloadBuf.length), payloadBuf]);
    const encodeDouble = (fn, val) => {
      const b = Buffer.alloc(8);
      b.writeDoubleLE(val, 0);
      return Buffer.concat([encodeVarint((fn << 3) | 1), b]);
    };

    // Paragraph message: field 5 (lhm) = 1.0, field 7 (minLh dummy) = 1.0, field 8 (lineSpacing) = 10, field 9 (paragraphSpacing) = 18
    const paraMsg = Buffer.concat([
      encodeDouble(5, 1.0),
      encodeDouble(7, 1.0),
      encodeDouble(8, 10.0),
      encodeDouble(9, 18.0)
    ]);
    const attrMsg = encodeLen(6, paraMsg);
    const rtfFromProto = Buffer.from(
      "{\\rtf1{\\fonttbl\\f0\\fnil Montserrat-Bold;}\\pard\\f0\\fs140 Saudara yang dikasihi Tuhan}",
      "utf8"
    );
    const decodedProto = decodeTextElement(
      Buffer.concat([encodeLen(3, attrMsg), encodeLen(5, rtfFromProto)])
    );
    expect(decodedProto.lineHeightMultiple).toBe(1.0);
    expect(decodedProto.minimumLineHeight).toBe(0);
    expect(decodedProto.lineSpacing).toBe(10);
    expect(decodedProto.paragraphSpacing).toBe(18);

    // RTF override with \sl360\slmult1 (1.5x), \slleading200 (10pt), \sa240 (12pt), \sb80 (4pt)
    const rtfOverride =
      "{\\rtf1{\\fonttbl\\f0\\fnil Montserrat-Bold;}\\pard\\sl360\\slmult1\\slleading200\\sa240\\sb80\\f0\\fs140 Votum dan Salam}";
    const rtfMeta = parseRtfMetadata(rtfOverride);
    expect(rtfMeta.lineHeightMultiple).toBe(1.5);
    expect(rtfMeta.lineSpacing).toBe(10);
    expect(rtfMeta.paragraphSpacing).toBe(12);
    expect(rtfMeta.paragraphSpacingBefore).toBe(4);
  });

  it("decodes RTF superscript verse numbers (\\super and smaller inline \\fs) and multi-size lines", () => {
    const rtfSuper =
      "{\\rtf0{\\fonttbl\\f0\\fnil BritannicBold;}\\pard\\f0\\fs160\\super 16\\nosupersub  Karena begitu besar kasih Allah}";
    const metaSuper = parseRtfMetadata(rtfSuper);
    expect(metaSuper.fontSize).toBe(80);
    expect(metaSuper.plainText).toBe("¹⁶ Karena begitu besar kasih Allah");

    const rtfSmallerInline =
      "{\\rtf0{\\fonttbl\\f0\\fnil Montserrat-Bold;}\\pard\\f0\\fs84 19 \\fs140 Pada waktu itu datanglah Yesus}";
    const metaInline = parseRtfMetadata(rtfSmallerInline);
    expect(metaInline.fontSize).toBe(70);
    expect(metaInline.plainText).toBe("¹⁹ Pada waktu itu datanglah Yesus");

    const rtfMultiLineSizes =
      "{\\rtf0{\\fonttbl\\f0\\fnil Montserrat-Bold;}\\pard\\f0\\fs180 GOODNESS OF GOD\\par\\pard\\f0\\fs130 Bethel Music}";
    const metaMulti = parseRtfMetadata(rtfMultiLineSizes);
    expect(metaMulti.fontSize).toBe(90);
    expect(metaMulti.lineFontScales).toEqual([1, Number((65 / 90).toFixed(4))]);
  });

  it("resolves new playlist item's cue across Libraries when presentationPath still points to previous item", () => {
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");

    const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), "pro-ws-test-"));
    const libDir = path.join(tmpWs, "Libraries", "Ibadah");
    fs.mkdirSync(libDir, { recursive: true });

    const encodeVarint = (n) => {
      const out = [];
      let v = n >>> 0;
      while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80);
        v >>>= 7;
      }
      out.push(v);
      return Buffer.from(out);
    };
    const encodeLen = (fn, payloadBuf) =>
      Buffer.concat([encodeVarint((fn << 3) | 2), encodeVarint(payloadBuf.length), payloadBuf]);
    const encodeDouble = (fn, val) => {
      const b = Buffer.alloc(8);
      b.writeDoubleLE(val, 0);
      return Buffer.concat([encodeVarint((fn << 3) | 1), b]);
    };
    const encodeVarintField = (fn, val) =>
      Buffer.concat([encodeVarint((fn << 3) | 0), encodeVarint(val)]);

    const buildMiniProBuffer = (cueUuidStr, boxX, boxY) => {
      const origin = Buffer.concat([encodeDouble(1, boxX), encodeDouble(2, boxY)]);
      const size = Buffer.concat([encodeDouble(1, 800), encodeDouble(2, 160)]);
      const rect = Buffer.concat([encodeLen(1, origin), encodeLen(2, size)]);
      const rtf = Buffer.from("{\\rtf1{\\fonttbl\\f0\\fnil Arial;}\\fs96 Haleluya}", "utf8");
      const textEl = encodeLen(5, rtf);
      const ge = Buffer.concat([
        encodeLen(1, encodeLen(1, Buffer.from("tb-1", "utf8"))),
        encodeLen(3, rect),
        encodeLen(13, textEl)
      ]);
      const slideEl = Buffer.concat([encodeLen(1, ge), encodeVarintField(4, 2)]);
      const baseSlide = Buffer.concat([
        encodeLen(1, slideEl),
        encodeLen(7, encodeLen(1, Buffer.from("slide-1", "utf8")))
      ]);
      const presSlide = encodeLen(1, baseSlide);
      const slideAct = encodeLen(2, presSlide);
      const action = Buffer.concat([encodeVarintField(9, 11), encodeLen(23, slideAct)]);
      const cue = Buffer.concat([
        encodeLen(1, encodeLen(1, Buffer.from(cueUuidStr, "utf8"))),
        encodeLen(10, action)
      ]);
      return encodeLen(13, cue);
    };

    try {
      const unthemedPath = path.join(libDir, "UnthemedSong.pro");
      const themedPath = path.join(libDir, "ThemedSong.pro");
      fs.writeFileSync(unthemedPath, buildMiniProBuffer("cue-unthemed-1", 40, 280));
      fs.writeFileSync(themedPath, buildMiniProBuffer("cue-themed-2", 526, 870));

      // Simulate playlist click: presentationPath still points to UnthemedSong.pro, but cueUuid is cue-themed-2!
      const resolved = resolveSlideTheme({
        presentationPath: unthemedPath,
        cueUuid: "cue-themed-2",
        customWorkspaceDir: tmpWs,
        proHost: "198.51.100.10", // remote flag isolates test to tmpWs only
        liveText: "Haleluya"
      });

      expect(resolved).toBeTruthy();
      expect(resolved.resolvedPresentationPath).toBe(themedPath);
      expect(resolved.layout.elements[0].bounds.x).toBe(526);
      expect(resolved.layout.elements[0].bounds.y).toBe(870);
    } finally {
      fs.rmSync(tmpWs, { recursive: true, force: true });
    }
  });
});
