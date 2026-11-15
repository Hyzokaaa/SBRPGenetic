import { describe, expect, it } from 'vitest'
import { duration, fixed, instanceShort, launchDate, percent, pValue, signedPercent } from './format'

describe('formato de números', () => {
  it('pone signo al gap salvo cuando se redondea a cero', () => {
    expect(signedPercent(0.0182)).toBe('+1.82 %')
    expect(signedPercent(-0.1019)).toBe('−10.19 %')
    expect(signedPercent(-0.00002)).toBe('0.00 %')
    expect(signedPercent(null)).toBe('—')
  })
  it('formatea porcentajes, decimales y p-valores', () => {
    expect(percent(0.5, 0)).toBe('50 %')
    expect(fixed(1234.5)).toBe('1,234.50')
    expect(pValue(0.0004)).toBe('p < 0.001')
    expect(pValue(0.0423)).toBe('p = 0.042')
  })
  it('escribe duraciones aproximadas', () => {
    expect(duration(12)).toBe('12 s')
    expect(duration(960)).toBe('16 min')
    expect(duration(7500)).toBe('2 h 5 min')
    expect(duration(7200)).toBe('2 h')
  })
  it('da nombres cortos a lanzamientos e instancias', () => {
    expect(launchDate('20261113_202621')).toBe('13/11/2026 20:26')
    expect(instanceShort('inst54-7s20-100-c50-w20')).toBe('inst54')
  })
})
