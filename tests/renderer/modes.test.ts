// Learning modes are declared by modules (modeHome.look): every mode id has exactly one module that brings it, with a
// complete look, so the shell, the logo and the mode menu never need to know a mode by name.
import { describe, expect, it } from 'vitest'
import { MODULES_RENDERER } from '../../src/modules/registry.renderer'
import { DEFAULT_MODE, modeColour, modeEntry, MODES } from '../../src/renderer/src/lib/modes'
import { APP_MODES } from '../../src/shared/types'

const HEX = /^#[0-9a-f]{6}$/i

describe('learning modes come from modules', () => {
  it('has exactly one module per mode id, and the default mode exists', () => {
    const declared = MODULES_RENDERER.flatMap((m) => (m.modeHome ? [m.modeHome.mode] : []))
    expect([...declared].sort()).toEqual([...APP_MODES].sort())
    expect(MODES.map((m) => m.id)).toContain(DEFAULT_MODE)
    expect(new Set(MODES.map((m) => m.look.order)).size).toBe(MODES.length)
  })

  it('gives every mode a complete look whose logo mark stays under the B&T letters', () => {
    for (const { id, path, look } of MODES) {
      expect(path.startsWith('/'), id).toBe(true)
      expect(look.name.vi && look.name.en && look.word && look.tag.vi && look.desc.vi, id).toBeTruthy()
      expect(look.brand.bg, id).toMatch(HEX)
      expect(look.brand.mark, id).toMatch(HEX)
      if (look.accent)
        expect(
          [look.accent.dark, look.accent.light].every((c) => HEX.test(c)),
          id,
        ).toBe(true)
      expect(look.brand.marks.length, id).toBeGreaterThan(0)
      for (const m of look.brand.marks) {
        const ys = [...m.d.matchAll(/-?\d+(?:\.\d+)?/g)].map((x) => Number(x[0])).filter((_, i) => i % 2 === 1)
        expect(Math.min(...ys), `${id} ${m.d}`).toBeGreaterThanOrEqual(176)
        expect(Math.max(...ys), `${id} ${m.d}`).toBeLessThanOrEqual(232)
      }
      // headings never fall back to a serif face
      if (look.displayFont) expect(look.displayFont, id).not.toMatch(/(^|,\s*)serif\s*$|Cambria|Georgia|Times/)
    }
  })

  it('falls back to the default mode for an unknown id and colours each mode for the menu', () => {
    expect(modeEntry('nope' as never).id).toBe(DEFAULT_MODE)
    for (const { look } of MODES) {
      expect(modeColour(look, true)).toMatch(HEX)
      expect(modeColour(look, false)).toMatch(HEX)
    }
  })
})
