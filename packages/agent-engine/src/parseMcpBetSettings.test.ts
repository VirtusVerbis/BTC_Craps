import { describe, expect, it } from 'vitest'
import { STARTER_BANK } from './agentConstants'
import { parseMcpBetSettings } from './parseMcpBetSettings'

const goldenSettings = {
  sameBet: false,
  darkSide: false,
  comeOut: [
    {
      id: 'locked-pass',
      phase: 'comeOut' as const,
      kind: 'pass' as const,
      number: null,
      spot: null,
      dollars: 5,
      locked: true,
    },
    {
      id: 'field-1',
      phase: 'comeOut' as const,
      kind: 'field' as const,
      number: null,
      spot: null,
      dollars: 5,
      locked: false,
    },
  ],
  point: [
    {
      id: 'place-6',
      phase: 'point' as const,
      kind: 'place' as const,
      number: 6,
      spot: null,
      dollars: 12,
      locked: false,
    },
  ],
}

describe('parseMcpBetSettings', () => {
  it('accepts play-round.ps1 golden settings', () => {
    const out = parseMcpBetSettings(goldenSettings)
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.settings.darkSide).toBe(false)
    expect(out.settings.comeOut.some((r) => r.kind === 'pass' && r.locked)).toBe(true)
    expect(out.settings.point.some((r) => r.kind === 'place' && r.number === 6)).toBe(true)
  })

  it('rejects negative dollars', () => {
    const out = parseMcpBetSettings({
      comeOut: [{ id: 'x', phase: 'comeOut', kind: 'pass', number: null, spot: null, dollars: -100, locked: true }],
    })
    expect(out.ok).toBe(false)
  })

  it('rejects wrong top-level shape', () => {
    expect(parseMcpBetSettings({ passLine: -100 }).ok).toBe(false)
    expect(parseMcpBetSettings({ strategy: 'invalid' }).ok).toBe(false)
  })

  it('rejects invalid kind', () => {
    const out = parseMcpBetSettings({
      comeOut: [
        { id: 'x', phase: 'comeOut', kind: 'invalid', number: null, spot: null, dollars: 5, locked: false },
      ],
    })
    expect(out.ok).toBe(false)
  })

  it('rejects non-object settings', () => {
    expect(parseMcpBetSettings(null).ok).toBe(false)
    expect(parseMcpBetSettings([]).ok).toBe(false)
  })

  it('rejects fractional rule dollars', () => {
    const out = parseMcpBetSettings({
      comeOut: [
        { id: 'x', phase: 'comeOut', kind: 'pass', number: null, spot: null, dollars: 2_500_000.5, locked: true },
      ],
    })
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(out.message).toMatch(/whole dollars/)
  })

  it('rejects comeOut stake total over purse cap', () => {
    const out = parseMcpBetSettings(
      {
        comeOut: [
          {
            id: 'field-big',
            phase: 'comeOut',
            kind: 'field',
            number: null,
            spot: null,
            dollars: 350_000_000,
            locked: false,
          },
          {
            id: 'seven-big',
            phase: 'comeOut',
            kind: 'anySeven',
            number: null,
            spot: null,
            dollars: 350_000_000,
            locked: false,
          },
        ],
      },
      { purseCap: 526_500_000 },
    )
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(out.message).toMatch(/comeOut stake total/)
  })

  it('defaults phase cap to starter bank', () => {
    const rule = {
      id: 'big',
      phase: 'comeOut' as const,
      kind: 'field' as const,
      number: null,
      spot: null,
      dollars: STARTER_BANK,
      locked: false,
    }
    const out = parseMcpBetSettings({ comeOut: [rule, { ...rule, id: 'big-2', kind: 'anySeven' as const }] })
    expect(out.ok).toBe(false)
  })
})