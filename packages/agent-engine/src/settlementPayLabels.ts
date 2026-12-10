import { LAY_ODDS_PAY, PLACE_PAY, TAKE_ODDS_PAY, isPointNumber } from './crapsPayouts'
import type { FeltKind } from './shooterSlip'

/** Human pay ratio for MCP settlement lines (profit per booked unit multiple). */
export const standardPayLabel = (
  kind: FeltKind,
  number: number | null,
  tablePoint: number | null = null,
): string | undefined => {
  if (kind === 'pass' || kind === 'dont' || kind === 'come' || kind === 'dontCome') return '1:1'
  if (kind === 'field') return '1:1 (3:1 on 2 and 12)'
  if (kind === 'place' && number != null && isPointNumber(number)) {
    const pay = PLACE_PAY[number]
    return `${pay.profit}:${pay.unit}`
  }
  if (kind === 'lay' && number != null && isPointNumber(number)) {
    const pay = LAY_ODDS_PAY[number]
    return `${pay.profit}:${pay.unit}`
  }
  if (kind === 'passOdds' || kind === 'dontOdds') {
    const n = tablePoint
    if (n != null && isPointNumber(n)) {
      const pay = kind === 'passOdds' ? TAKE_ODDS_PAY[n] : LAY_ODDS_PAY[n]
      return `${pay.profit}:${pay.unit}`
    }
  }
  if (kind === 'comeOdds' && number != null && isPointNumber(number)) {
    const pay = TAKE_ODDS_PAY[number]
    return `${pay.profit}:${pay.unit}`
  }
  if (kind === 'dontComeOdds' && number != null && isPointNumber(number)) {
    const pay = LAY_ODDS_PAY[number]
    return `${pay.profit}:${pay.unit}`
  }
  if (kind === 'anySeven') return '4:1'
  if (kind === 'anyCraps') return '7:1'
  if (kind === 'hard' && number != null) {
    if (number === 4 || number === 10) return '7:1'
    if (number === 6 || number === 8) return '9:1'
  }
  return undefined
}