import { describe, it, expect } from "vitest";
import {
  isLinkedSlideElement,
  resolvePropTextsByElementId
} from "../propTextResolver.js";

describe("propTextResolver (ProPresenter Props Linked Text)", () => {
  it("detects Match Element and Current Slide Match Element Name placeholders", () => {
    expect(
      isLinkedSlideElement({
        isTextBox: true,
        text: { plainText: "Current Slide Match Element Name" }
      })
    ).toBe(true);
    expect(
      isLinkedSlideElement({
        isTextBox: true,
        text: { plainText: "Match Element" }
      })
    ).toBe(true);
    expect(
      isLinkedSlideElement({
        isTextBox: true,
        text: { plainText: "Current Slide Text" }
      })
    ).toBe(true);
    expect(
      isLinkedSlideElement({
        isTextBox: true,
        text: { plainText: "IBADAH Malam Natal" },
        hasDataLink: false
      })
    ).toBe(false);
    expect(
      isLinkedSlideElement({
        isTextBox: true,
        text: { plainText: "01:35 PM" },
        hasDataLink: true,
        dataLinkKind: "clock-or-timer"
      })
    ).toBe(false);
  });

  it("maps 2-box Bible Prop (Match Element + Current Slide Match Element Name) correctly", () => {
    const elements = [
      {
        id: "ref-box",
        isTextBox: true,
        bounds: { x: 100, y: 780, width: 320, height: 60 },
        text: { plainText: "Match Element" }
      },
      {
        id: "body-box",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 180 },
        text: { plainText: "Current Slide Match Element Name" }
      }
    ];
    const liveText =
      "Lukas 2:1-14\n2Inilah pendaftaran yang pertama kali diadakan sewaktu Kirenius menjadi wali negeri di Siria.";

    const map = resolvePropTextsByElementId(elements, liveText);
    expect(map.get("ref-box")).toBe("Lukas 2:1-14");
    expect(map.get("body-box")).toBe(
      "²Inilah pendaftaran yang pertama kali diadakan sewaktu Kirenius menjadi wali negeri di Siria."
    );
  });

  it("preserves static header text while substituting single linked lyric box", () => {
    const elements = [
      {
        id: "static-title",
        isTextBox: true,
        bounds: { x: 40, y: 860, width: 300, height: 100 },
        text: { plainText: "IBADAH Malam Natal" },
        hasDataLink: false
      },
      {
        id: "lyric-box",
        isTextBox: true,
        bounds: { x: 400, y: 860, width: 1120, height: 100 },
        text: { plainText: "Current Slide Text" },
        hasDataLink: true,
        dataLinkKind: "slide"
      }
    ];

    const map = resolvePropTextsByElementId(elements, "DUNIA TERLELAP");
    expect(map.get("static-title")).toBe("IBADAH Malam Natal");
    expect(map.get("lyric-box")).toBe("DUNIA TERLELAP");
  });

  it("clears secondary linked placeholder on single-line non-Bible slides", () => {
    const elements = [
      {
        id: "sub",
        isTextBox: true,
        bounds: { x: 100, y: 780, width: 320, height: 60 },
        text: { plainText: "Match Element" }
      },
      {
        id: "main",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 180 },
        text: { plainText: "Current Slide Match Element Name" }
      }
    ];

    const map = resolvePropTextsByElementId(elements, "DUNIA TERLELAP");
    expect(map.get("main")).toBe("DUNIA TERLELAP");
    expect(map.get("sub")).toBe("");
  });

  it("splits short speaker/label line (P3) into secondary pill box when cueTextBoxes unavailable", () => {
    const elements = [
      {
        id: "sub",
        isTextBox: true,
        bounds: { x: 100, y: 780, width: 220, height: 60 },
        text: { plainText: "Match Element" }
      },
      {
        id: "main",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 180 },
        text: { plainText: "Current Slide Match Element Name" }
      }
    ];
    const liveText =
      "Para gembala pulang sambil memuliakan dan memuji Allah atas segala sesuatu yang mereka dengar dan lihat. Kita pun telah menerima anugerah Allah.\nP3";

    const map = resolvePropTextsByElementId(elements, liveText);
    expect(map.get("sub")).toBe("P3");
    expect(map.get("main")).toBe(
      "Para gembala pulang sambil memuliakan dan memuji Allah atas segala sesuatu yang mereka dengar dan lihat. Kita pun telah menerima anugerah Allah."
    );
  });

  it("matches multi-box Prop elements to slide cueTextBoxes by element name and area", () => {
    const propEls = [
      {
        id: "prop-label",
        name: "Role",
        isTextBox: true,
        bounds: { x: 100, y: 780, width: 220, height: 60 },
        text: { plainText: "Match Element" },
        hasDataLink: true,
        dataLinkKind: "slide",
        dataLinkTargetName: "Role"
      },
      {
        id: "prop-body",
        name: "Body",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 180 },
        text: { plainText: "Current Slide Match Element Name" },
        hasDataLink: true,
        dataLinkKind: "slide"
      }
    ];
    const cueTextBoxes = [
      {
        name: "Role",
        isTextBox: true,
        bounds: { x: 100, y: 200, width: 200, height: 60 },
        text: { plainText: "P3" }
      },
      {
        name: "MainText",
        isTextBox: true,
        bounds: { x: 100, y: 300, width: 1600, height: 400 },
        text: { plainText: "Para gembala pulang..." }
      }
    ];

    const map = resolvePropTextsByElementId(propEls, "ignored", cueTextBoxes);
    expect(map.get("prop-label")).toBe("P3");
    expect(map.get("prop-body")).toBe("Para gembala pulang...");
  });

  it("picks largest cueTextBox on single-box unnamed Prop so header text does not leak in", () => {
    const propEls = [
      {
        id: "only-box",
        name: "",
        isTextBox: true,
        bounds: { x: 100, y: 80, width: 1720, height: 180 },
        text: { plainText: "" }
      }
    ];
    const cueTextBoxes = [
      {
        name: "Title",
        isTextBox: true,
        bounds: { x: 100, y: 40, width: 500, height: 60 },
        text: { plainText: "Pengakuan Iman Rasuli" }
      },
      {
        name: "Body",
        isTextBox: true,
        bounds: { x: 100, y: 120, width: 1600, height: 500 },
        text: {
          plainText:
            "Aku percaya kepada Allah,\nBapa yang mahakuasa,\nKhalik langit dan bumi."
        }
      }
    ];

    const map = resolvePropTextsByElementId(
      propEls,
      "Aku percaya kepada Allah,\nBapa yang mahakuasa,\nKhalik langit dan bumi.\nPengakuan Iman Rasuli",
      cueTextBoxes,
      "PENGAKUAN IMAN RASULI"
    );
    expect(map.get("only-box")).toBe(
      "Aku percaya kepada Allah,\nBapa yang mahakuasa,\nKhalik langit dan bumi."
    );

    const fallbackMap = resolvePropTextsByElementId(
      propEls,
      "Aku percaya kepada Allah,\nBapa yang mahakuasa,\nKhalik langit dan bumi.\nPengakuan Iman Rasuli",
      [],
      "PENGAKUAN IMAN RASULI"
    );
    expect(fallbackMap.get("only-box")).toBe(
      "Aku percaya kepada Allah,\nBapa yang mahakuasa,\nKhalik langit dan bumi."
    );
  });

  it("clears linked placeholder text when slide is empty instead of flashing editor label", () => {
    const propEls = [
      {
        id: "p1",
        isTextBox: true,
        bounds: { x: 100, y: 780, width: 220, height: 60 },
        text: { plainText: "Match Element" }
      },
      {
        id: "p2",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 180 },
        text: { plainText: "Current Slide Match Element Name" }
      },
      {
        id: "static",
        isTextBox: true,
        bounds: { x: 100, y: 700, width: 300, height: 60 },
        text: { plainText: "IBADAH Malam Natal" },
        hasDataLink: false
      }
    ];
    const map = resolvePropTextsByElementId(propEls, "", []);
    expect(map.get("p1")).toBe("");
    expect(map.get("p2")).toBe("");
    expect(map.get("static")).toBe("IBADAH Malam Natal");
  });

  it("does not misclassify prose containing a Bible citation (2 KORINTUS 9: 7) as a ref pill", () => {
    const bodyText =
      "Karena itu marilah menyatakan syukur kita melalui persembahan. Firman Tuhan dalam 2 KORINTUS 9: 7 mengatakan:";
    const propEls = [
      {
        id: "label-pill",
        isTextBox: true,
        bounds: { x: 100, y: 760, width: 220, height: 60 },
        text: { plainText: "Match Element" }
      },
      {
        id: "body-card",
        isTextBox: true,
        bounds: { x: 100, y: 840, width: 1720, height: 200 },
        text: { plainText: "Current Slide Match Element Name" }
      }
    ];

    // Fallback (no cueTextBoxes): previously swapped because BIBLE_REF_LINE_RE matched prose!
    const fallbackMap = resolvePropTextsByElementId(
      propEls,
      `${bodyText}\nP3`,
      []
    );
    expect(fallbackMap.get("body-card")).toBe(bodyText);
    expect(fallbackMap.get("label-pill")).toBe("P3");

    // cueTextBoxes present, even when label cue box accidentally has a larger area than body cue box
    const cueTextBoxes = [
      {
        name: "Speaker",
        isTextBox: true,
        bounds: { x: 100, y: 100, width: 1600, height: 400 },
        text: { plainText: "P3" }
      },
      {
        name: "Liturgis",
        isTextBox: true,
        bounds: { x: 100, y: 520, width: 1500, height: 300 },
        text: { plainText: bodyText }
      }
    ];
    const cueMap = resolvePropTextsByElementId(propEls, `${bodyText}\nP3`, cueTextBoxes);
    expect(cueMap.get("body-card")).toBe(bodyText);
    expect(cueMap.get("label-pill")).toBe("P3");
  });

  it("pairs bilingual 2-box Props top-to-bottom by Y center even when bottom box has larger area", () => {
    const line1 = "THE MAJESTY AND GLORY OF YOUR NAME";
    const line2 = "KEAGUNGAN DAN KEMULIAAN NAMA-MU";
    const propEls = [
      {
        id: "top-box",
        isTextBox: true,
        bounds: { x: 100, y: 860, width: 1720, height: 78 },
        text: { plainText: "Match Element" }
      },
      {
        id: "bottom-box",
        isTextBox: true,
        bounds: { x: 100, y: 948, width: 1720, height: 84 },
        text: { plainText: "Current Slide Match Element Name" }
      }
    ];
    const cueTextBoxes = [
      {
        name: "LineA",
        isTextBox: true,
        bounds: { x: 80, y: 400, width: 1760, height: 90 },
        text: { plainText: line1 }
      },
      {
        name: "LineB",
        isTextBox: true,
        bounds: { x: 80, y: 510, width: 1760, height: 110 },
        text: { plainText: line2 }
      }
    ];

    const cueMap = resolvePropTextsByElementId(propEls, `${line1}\n${line2}`, cueTextBoxes);
    expect(cueMap.get("top-box")).toBe(line1);
    expect(cueMap.get("bottom-box")).toBe(line2);

    const fallbackMap = resolvePropTextsByElementId(propEls, `${line1}\n${line2}`, []);
    expect(fallbackMap.get("top-box")).toBe(line1);
    expect(fallbackMap.get("bottom-box")).toBe(line2);
  });

  it("uses cueTextBoxes even without isTextBox flag and skips duplicate default 'Text' names so reversed liveText never swaps bilingual lines", () => {
    const englishTop = "AND SEE THE WORK OF YOUR FINGERS";
    const indoBottom = "DAN KUPANDANG KARYA JARI-MU";
    const propEls = [
      {
        id: "prop-top",
        name: "Text",
        isTextBox: true,
        bounds: { x: 100, y: 860, width: 1720, height: 78 },
        text: { plainText: "Current Slide Match Element Name" }
      },
      {
        id: "prop-bottom",
        name: "Text",
        isTextBox: true,
        bounds: { x: 100, y: 948, width: 1720, height: 70 },
        text: { plainText: "Match Element" }
      }
    ];
    // Simulates real resolveSlideTheme cueTextBoxes order (reversed z-order, missing isTextBox flag)
    const cueTextBoxes = [
      {
        name: "Text",
        bounds: { x: 80, y: 520, width: 1760, height: 90 },
        text: { plainText: indoBottom }
      },
      {
        name: "Text",
        bounds: { x: 80, y: 400, width: 1760, height: 90 },
        text: { plainText: englishTop }
      }
    ];
    // OpenAPI liveText arrives reversed relative to visual Y!
    const reversedLiveText = `${indoBottom}\n${englishTop}`;
    const map = resolvePropTextsByElementId(propEls, reversedLiveText, cueTextBoxes);
    expect(map.get("prop-top")).toBe(englishTop);
    expect(map.get("prop-bottom")).toBe(indoBottom);
  });
});
