import { describe, expect, it } from 'vitest'
import { properNouns } from './smartAdd.ts'

describe('properNouns', () => {
  it('masks the name without a leading "Met"', () => {
    expect(properNouns('Met Dana Kim at NeurIPS, PM at Northwind Labs')).toEqual(['Dana Kim', 'NeurIPS', 'PM', 'Northwind Labs'])
  })
})
