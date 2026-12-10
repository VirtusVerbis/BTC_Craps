import { describe, expect, it } from 'vitest'
import { buildSeatTableProfile } from './mcpTableSnapshot'

describe('mcpTableSnapshot', () => {
  it('headline includes place number', () => {
    const p = buildSeatTableProfile(
      {
        sameBet: false,
        darkSide: false,
        comeOut: [
          {
            id: 'p',
            phase: 'comeOut',
            kind: 'pass',
            number: null,
            spot: null,
            dollars: 1,
            locked: true,
          },
        ],
        point: [
          {
            id: 'pl',
            phase: 'point',
            kind: 'place',
            number: 6,
            spot: null,
            dollars: 1,
            locked: false,
          },
        ],
      },
      0,
    )
    expect(p.headline).toBe('pass + place 6')
  })

  it('stops the headline after two side bets and counts the rest', () => {
    const p = buildSeatTableProfile(
      {
        sameBet: false,
        darkSide: false,
        comeOut: [],
        point: [
          { id: 'f', phase: 'point', kind: 'field', number: null, spot: null, dollars: 1, locked: false },
          { id: 'p6', phase: 'point', kind: 'place', number: 6, spot: null, dollars: 1, locked: false },
          { id: 'p8', phase: 'point', kind: 'place', number: 8, spot: null, dollars: 1, locked: false },
          { id: 'p5', phase: 'point', kind: 'place', number: 5, spot: null, dollars: 1, locked: false },
        ],
      },
      0,
    )
    expect(p.headline).toBe('pass + field + place 6 (+2 more)')
  })
})