import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Theme semantic tokens WCAG AA contrast', () => {
  const darkTokens = {
    bgCanvas: '#160D1F',
    bgCard: '#24152F',
    bgElevated: '#352341',
    bgInteractive: '#4B345B',
    bgInput: '#1C1026',
    textMain: '#FFF9EE',
    textSecondary: '#D2C4D9',
    accentPrimary: '#E4D3EF',
    accentPrimaryFg: '#160D1F',
    accentSoft: '#C6A5D7',
    highlight: '#EEE3B0',
    highlightFg: '#24152F',
  };

  const lightTokens = {
    bgCanvas: '#F5EFF9',
    bgCard: '#FFFDF7',
    bgElevated: '#E9DFF0',
    bgInteractive: '#DFD1EA',
    bgInput: '#FFFFFF',
    textMain: '#24152F',
    textSecondary: '#62566A',
    accentPrimary: '#500071',
    accentPrimaryFg: '#FFFDF7',
    highlight: '#EEE3B0',
    highlightFg: '#24152F',
  };

  it('meets WCAG AA (>= 4.5:1) for all dark theme text, interactive, and input pairs', () => {
    expect(contrastRatio(darkTokens.textMain, darkTokens.bgCanvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textMain, darkTokens.bgCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textMain, darkTokens.bgElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textMain, darkTokens.bgInteractive)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textMain, darkTokens.bgInput)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textSecondary, darkTokens.bgCanvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textSecondary, darkTokens.bgCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.textSecondary, darkTokens.bgElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.accentPrimaryFg, darkTokens.accentPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.accentSoft, darkTokens.bgCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.highlight, darkTokens.bgElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTokens.highlightFg, darkTokens.highlight)).toBeGreaterThanOrEqual(4.5);
  });

  it('meets WCAG AA (>= 4.5:1) for all light theme text, interactive, and input pairs', () => {
    expect(contrastRatio(lightTokens.textMain, lightTokens.bgCanvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textMain, lightTokens.bgCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textMain, lightTokens.bgElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textMain, lightTokens.bgInteractive)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textMain, lightTokens.bgInput)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textSecondary, lightTokens.bgCanvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textSecondary, lightTokens.bgCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.textSecondary, lightTokens.bgElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.accentPrimaryFg, lightTokens.accentPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTokens.highlightFg, lightTokens.highlight)).toBeGreaterThanOrEqual(4.5);
  });
});
