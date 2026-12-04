import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, buttonVariants } from "./button";
import { ZzzTransitionOverlay } from "@/components/layout/ZzzTransitionOverlay";

const EMOJI_OR_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

describe("buttonVariants", () => {
  it("applies float lift, press squash, deeper hover shadow, and GPU-safe transitions without box-shadow transition", () => {
    const variants = ["default", "secondary", "outline", "destructive"] as const;
    const sizes = ["default", "sm", "lg", "icon"] as const;

    for (const variant of variants) {
      for (const size of sizes) {
        const classes = buttonVariants({ variant, size });
        expect(classes).toContain("group");
        expect(classes).toContain("zzz-btn");
        expect(classes).toContain("hover:-translate-y-[2px]");
        expect(classes).toContain("hover:shadow-[4px_6px_0px_#050608]");
        expect(classes).toContain("active:translate-x-[3px]");
        expect(classes).toContain("active:translate-y-[3px]");
        expect(classes).toContain("active:shadow-[1px_1px_0px_#050608]");
        expect(classes).toContain(
          "transition-[transform,opacity,background-color,border-color]"
        );
        expect(classes).not.toContain("transition-all");
        expect(classes).not.toMatch(/transition-\[[^\]]*box-shadow/);
      }
    }
  });

  it("keeps ghost variant flat and shadowless without hover lift", () => {
    const ghostClasses = buttonVariants({ variant: "ghost", size: "icon" });
    expect(ghostClasses).toContain("shadow-none");
    expect(ghostClasses).toContain("hover:translate-y-0");
    expect(ghostClasses).toContain("hover:shadow-none");
    expect(ghostClasses).toContain("active:translate-x-0");
    expect(ghostClasses).toContain("active:translate-y-0");
    expect(ghostClasses).toContain("active:shadow-none");
    expect(ghostClasses).not.toContain("transition-all");
    expect(ghostClasses).not.toMatch(/transition-\[[^\]]*box-shadow/);
  });
});

describe("Button component markup", () => {
  it("renders idle state with direct children and internal clipped glint/zap layers on non-ghost variants", () => {
    const html = renderToStaticMarkup(
      React.createElement(Button, null, "PLACE BET")
    );
    expect(html).toContain("PLACE BET");
    expect(html).toContain("overflow-hidden");
    expect(html).toContain("zzz-glint-layer");
    expect(html).toContain("zzz-zap-layer");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });

  it("omits glint and zap layers on ghost variant", () => {
    const html = renderToStaticMarkup(
      React.createElement(Button, { variant: "ghost", size: "icon" }, "X")
    );
    expect(html).not.toContain("zzz-glint-layer");
    expect(html).not.toContain("zzz-zap-layer");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });

  it("renders loading state with disabled, aria-busy, spinning ZZZ disc SVG, and loadingText", () => {
    const defaultLoadingHtml = renderToStaticMarkup(
      React.createElement(Button, { status: "loading" }, "SUBMIT")
    );
    expect(defaultLoadingHtml).toContain("disabled");
    expect(defaultLoadingHtml).toContain('aria-busy="true"');
    expect(defaultLoadingHtml).toContain("animate-zzz-disc-spin");
    expect(defaultLoadingHtml).toContain("<svg");
    expect(defaultLoadingHtml).toContain("SYNCING...");
    expect(defaultLoadingHtml).not.toContain("SUBMIT");
    expect(defaultLoadingHtml).not.toContain("zzz-glint-layer");
    expect(defaultLoadingHtml).not.toMatch(EMOJI_OR_DINGBAT_REGEX);

    const customLoadingHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { status: "loading", loadingText: "LOCKING..." },
        "SUBMIT"
      )
    );
    expect(customLoadingHtml).toContain("LOCKING...");
  });

  it("renders success state with Lucide Check SVG, combo-slam flash, and successText without emoji/dingbats", () => {
    const defaultSuccessHtml = renderToStaticMarkup(
      React.createElement(Button, { status: "success" }, "SUBMIT")
    );
    expect(defaultSuccessHtml).toContain("DONE");
    expect(defaultSuccessHtml).toContain("animate-combo-slam");
    expect(defaultSuccessHtml).toContain("<svg");
    expect(defaultSuccessHtml).not.toContain("SUBMIT");
    expect(defaultSuccessHtml).not.toMatch(EMOJI_OR_DINGBAT_REGEX);

    const customSuccessHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { status: "success", successText: "LOCKED" },
        "SUBMIT"
      )
    );
    expect(customSuccessHtml).toContain("LOCKED");
    expect(customSuccessHtml).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });

  it("hides loadingText and successText for size='icon'", () => {
    const iconLoading = renderToStaticMarkup(
      React.createElement(
        Button,
        { status: "loading", size: "icon", "aria-label": "Sync" },
        "S"
      )
    );
    expect(iconLoading).toContain("animate-zzz-disc-spin");
    expect(iconLoading).not.toContain("SYNCING...");

    const iconSuccess = renderToStaticMarkup(
      React.createElement(
        Button,
        { status: "success", size: "icon", "aria-label": "Done" },
        "S"
      )
    );
    expect(iconSuccess).toContain("animate-combo-slam");
    expect(iconSuccess).not.toContain("DONE");
  });
});

describe("ZzzTransitionOverlay markup", () => {
  it("renders empty markup when active is false", () => {
    const html = renderToStaticMarkup(
      React.createElement(ZzzTransitionOverlay, { active: false })
    );
    expect(html).toBe("");
  });

  it("renders ZZZ wipe curtain, emblem, spinning disc, and default/custom labels when active is true", () => {
    const defaultHtml = renderToStaticMarkup(
      React.createElement(ZzzTransitionOverlay, { active: true })
    );
    expect(defaultHtml).toContain("z-[80]");
    expect(defaultHtml).toContain("animate-zzz-curtain");
    expect(defaultHtml).toContain("zzz-stripes");
    expect(defaultHtml).toContain("animate-zzz-emblem");
    expect(defaultHtml).toContain("animate-zzz-disc-spin");
    expect(defaultHtml).toContain("HAMSTER HUB // ENTERING ARENA");
    expect(defaultHtml).not.toMatch(EMOJI_OR_DINGBAT_REGEX);

    const customHtml = renderToStaticMarkup(
      React.createElement(ZzzTransitionOverlay, {
        active: true,
        label: "STAGE SYNC // LIVE",
      })
    );
    expect(customHtml).toContain("STAGE SYNC // LIVE");
    expect(customHtml).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});
